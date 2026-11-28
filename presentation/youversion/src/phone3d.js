/* SourceView 3D phones · window.SV3D
   One shared three.js r149 renderer, a photographic phone rig and a scene manager for the deck.
   - Mounts: <div class="gl" data-gl="name"> inside <section class="slide">. When a slide gains
     the class `active`, the single canvas moves into its .gl, the named scene is built (or reused)
     and runs from t = 0. Rendering stops when the slide deactivates or the tab is hidden.
   - SV3D.register(name, factory): factory(api) -> {scene, camera, intro, update(t, dt), resize(w, h), dispose?}
     resize gets the on-screen CSS-pixel size of the .gl box (getBoundingClientRect).
   - SV3D.makePhone({screen, finish:'natural'|'black'|'white'|'blue', scale, delay}) -> THREE.Group
     with .setScreen(id, fadeSeconds, delay), .playlist(ids, hold, fade, offset), .screenMat.
   - ?view=presenter|overview: does nothing. ?export, ?still or reduced motion: one settled frame.
   Units: 1 = 1 cm. Every motion is a pure function of t, so replays are identical. */
(function () {
  'use strict';
  var THREE = window.THREE;
  var TAU = Math.PI * 2;
  var SV3D = window.SV3D = window.SV3D || {};
  var registry = {}, built = {}, MAX_BUILT = 4;
  var renderer = null, canvas = null, env = null, maxAniso = 1, failed = false;
  var started = false, disabled = false, still = false, screensReady = false;
  var current = null, pendingEl = null, building = null;
  var raf = 0, t0 = 0, last = 0, hiddenAt = 0, seekT = null, opacityNow = -1;
  var bufW = 0, bufH = 0, ghostCv = null, pwTimer = 0;
  var pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  var params = { still: false };
  var api = { THREE: THREE, renderer: null, env: null, makePhone: makePhone, screenTex: screenTex, params: params, pointer: pointer, clock: { t: 0 } };

  /* ───────────── small helpers ───────────── */
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(a, b, x) { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); }
  function ease(x) { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function spring(u, dur) {                 // damped spring 0 → 1 (slight overshoot), exactly 1 from `dur`
    if (u <= 0) return 0;
    if (u >= dur) return 1;
    var z = 0.68, w = 4.4 / (z * dur), wd = w * Math.sqrt(1 - z * z);
    var s = 1 - Math.exp(-z * w * u) * (Math.cos(wd * u) + (z * w / wd) * Math.sin(wd * u));
    return s + (1 - s) * smooth(dur * 0.72, dur, u);
  }
  function lin(hex) { return new THREE.Color(hex).convertSRGBToLinear(); }
  function cv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function rrPath(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  /* ───────────── phone geometry (cm) ───────────── */
  var SW = 1170, SH = 2532;
  var DH = 14.26, DW = DH * SW / SH;           // display, exactly the screen texture's aspect
  var BEZ = 0.16, LIP = 0.07, DZ = 0.39, RG = 0.045;
  var GW = DW + 2 * BEZ, GH = DH + 2 * BEZ;    // front glass outline
  var PW = GW + 2 * LIP, PH = GH + 2 * LIP;    // body: 7.05 × 14.72 × 0.78
  var ZT = DZ + 0.012;                         // glass top surface
  SV3D.size = { w: PW, h: PH, d: DZ * 2 };

  function squircle(w, h, r, seg) {            // continuous-curvature corners (superellipse n = 2.8)
    var R = Math.min(r * 1.33, w / 2, h / 2), e = 2 / 2.8, pts = [];
    var cs = [[w / 2 - R, h / 2 - R], [-w / 2 + R, h / 2 - R], [-w / 2 + R, -h / 2 + R], [w / 2 - R, -h / 2 + R]];
    for (var k = 0; k < 4; k++) {
      for (var i = 0; i <= seg; i++) {
        var th = (k + i / seg) * Math.PI / 2, c = Math.cos(th), s = Math.sin(th);
        pts.push(new THREE.Vector2(cs[k][0] + R * Math.sign(c) * Math.pow(Math.abs(c), e), cs[k][1] + R * Math.sign(s) * Math.pow(Math.abs(s), e)));
      }
    }
    return pts;
  }
  function normals(p) {
    var n = p.length, out = [];
    for (var i = 0; i < n; i++) {
      var a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
      var ax = b.x - a.x, ay = b.y - a.y, al = Math.hypot(ax, ay) || 1;
      var bx = c.x - b.x, by = c.y - b.y, bl = Math.hypot(bx, by) || 1;
      var tx = ax / al + bx / bl, ty = ay / al + by / bl, l = Math.hypot(tx, ty) || 1;
      out.push(new THREE.Vector2(ty / l, -tx / l));
    }
    return out;
  }
  function offset(p, n, d) { return p.map(function (q, i) { return new THREE.Vector2(q.x + n[i].x * d, q.y + n[i].y * d); }); }
  /* Sweep a profile [offset, z, normal-out, normal-z] round a closed outline, with smooth normals
     round the corners and hard edges where the profile repeats a point. */
  function sweep(p, n, prof) {
    var N = p.length, M = prof.length, pos = [], nor = [], idx = [], i, j;
    for (i = 0; i < N; i++) {
      for (j = 0; j < M; j++) {
        var q = prof[j];
        pos.push(p[i].x + n[i].x * q[0], p[i].y + n[i].y * q[0], q[1]);
        var nx = n[i].x * q[2], ny = n[i].y * q[2], l = Math.hypot(nx, ny, q[3]) || 1;
        nor.push(nx / l, ny / l, q[3] / l);
      }
    }
    for (i = 0; i < N; i++) {
      var i2 = (i + 1) % N;
      for (j = 0; j < M - 1; j++) {
        if (prof[j][0] === prof[j + 1][0] && prof[j][1] === prof[j + 1][1]) continue;
        var a = i * M + j, b = i2 * M + j, c = i2 * M + j + 1, d = i * M + j + 1;
        idx.push(a, d, b, b, d, c);
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return g;
  }
  function flat(pts, z, uv) {
    var g = new THREE.ShapeGeometry(new THREE.Shape(pts), 1);
    g.computeBoundingBox();
    var bb = g.boundingBox, P = g.attributes.position, U = g.attributes.uv;
    for (var i = 0; i < P.count; i++) {
      if (uv) U.setXY(i, (P.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (P.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
      P.setZ(i, z);
    }
    return g;
  }
  function capsule(w, h) {
    var s = new THREE.Shape(), r = h / 2;
    s.moveTo(-w / 2 + r, -r); s.lineTo(w / 2 - r, -r); s.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(-w / 2 + r, r); s.absarc(-w / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    return s;
  }
  var GEO = null;
  function geometry() {
    if (GEO) return GEO;
    var glass = squircle(GW, GH, 1.02, 22), gn = normals(glass);
    var body = offset(glass, gn, LIP), bn = normals(body);
    var c = 0.06, k = DZ - c;
    var frameProf = [
      [-0.10, DZ - 0.012, 0, 1], [-c, DZ, 0, 1],
      [-c, DZ, 0.5, 0.866], [-0.024, DZ - 0.024, 0.7071, 0.7071], [0, k, 0.866, 0.5],
      [0, k, 1, 0], [0, -k, 1, 0],
      [0, -k, 0.866, -0.5], [-0.024, -DZ + 0.024, 0.7071, -0.7071], [-c, -DZ, 0.5, -0.866],
      [-c, -DZ, 0, -1], [-0.10, -DZ + 0.012, 0, -1]
    ];
    var edgeProf = [];
    for (var i = 0; i <= 5; i++) {
      var a = i / 5 * Math.PI / 2;
      edgeProf.push([-RG + RG * Math.sin(a), ZT - RG + RG * Math.cos(a), Math.sin(a), Math.cos(a)]);
    }
    edgeProf.push([0, ZT - 0.1, 1, 0]);
    var cap = offset(glass, gn, -RG), disp = offset(glass, gn, -BEZ);
    var island = new THREE.ShapeGeometry(capsule(2.13, 0.626), 16);
    var iy = DH / 2 - 0.186 - 0.313;
    island.translate(0, iy, ZT + 0.004);
    var lens = new THREE.CircleGeometry(0.15, 24); lens.translate(0.66, iy, ZT + 0.005);
    var back = flat(glass, 0, false); back.rotateY(Math.PI); back.translate(0, 0, -DZ + 0.004);
    var plat = new THREE.ExtrudeGeometry(new THREE.Shape(squircle(3.7, 3.7, 0.82, 10)),
      { depth: 0.05, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 3, curveSegments: 4 });
    plat.rotateY(Math.PI); plat.translate(PW / 2 - 0.36 - 1.85, PH / 2 - 0.36 - 1.85, -DZ + 0.02);
    var ring = new THREE.CylinderGeometry(0.6, 0.64, 0.16, 40, 1); ring.rotateX(Math.PI / 2);
    var lensGlass = new THREE.CircleGeometry(0.5, 40); lensGlass.rotateY(Math.PI);
    var dot = new THREE.CircleGeometry(0.2, 24); dot.rotateY(Math.PI);
    function btn(len, side) {
      var s = new THREE.Shape(), w = 0.25, r = 0.11;
      s.moveTo(-w / 2 + r, -len / 2); s.lineTo(w / 2 - r, -len / 2); s.quadraticCurveTo(w / 2, -len / 2, w / 2, -len / 2 + r);
      s.lineTo(w / 2, len / 2 - r); s.quadraticCurveTo(w / 2, len / 2, w / 2 - r, len / 2); s.lineTo(-w / 2 + r, len / 2);
      s.quadraticCurveTo(-w / 2, len / 2, -w / 2, len / 2 - r); s.lineTo(-w / 2, -len / 2 + r); s.quadraticCurveTo(-w / 2, -len / 2, -w / 2 + r, -len / 2);
      var g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 4 });
      g.rotateY(side * Math.PI / 2);
      return g;
    }
    GEO = {
      frame: sweep(body, bn, frameProf), edge: sweep(glass, gn, edgeProf),
      cap: flat(cap, ZT, false), display: flat(disp, ZT + 0.002, true), top: flat(cap, ZT + 0.007, false),
      island: island, lens: lens, back: back, plat: plat, ring: ring, lensGlass: lensGlass, dot: dot,
      btnL: btn(1, -1), btnS: btn(0.6, -1), btnP: btn(1.7, 1)
    };
    return GEO;
  }

  /* ───────────── materials ───────────── */
  var FIN = {
    natural: { frame: '#8F9193', back: '#B9B7B0' },
    black: { frame: '#2A2B2D', back: '#2D2E31' },
    white: { frame: '#E8E6E1', back: '#E6E4DF' },
    blue: { frame: '#3B4A5C', back: '#3E4B5A' }
  };
  var MATS = {}, SHARED = null;
  function sharedMats() {
    if (SHARED) return SHARED;
    SHARED = {
      edge: new THREE.MeshPhysicalMaterial({ color: lin('#060607'), metalness: 0, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03 }),
      cap: new THREE.MeshBasicMaterial({ color: lin('#030304') }),
      island: new THREE.MeshBasicMaterial({ color: 0x000000 }),
      lens: new THREE.MeshBasicMaterial({ color: lin('#0D1220') }),
      top: new THREE.MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness: 0.035, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 1.7 }),
      lensGlass: new THREE.MeshPhysicalMaterial({ color: lin('#0A0D14'), metalness: 0.3, roughness: 0.08, clearcoat: 1 }),
      flash: new THREE.MeshStandardMaterial({ color: lin('#E9E3CF'), roughness: 0.45 })
    };
    return SHARED;
  }
  function finishMats(name) {
    if (MATS[name]) return MATS[name];
    var f = FIN[name] || FIN.natural;
    MATS[name] = {
      frame: new THREE.MeshPhysicalMaterial({ color: lin(f.frame), metalness: 1, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.22 }),
      back: new THREE.MeshPhysicalMaterial({ color: lin(f.back), metalness: 0, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.55 }),
      plat: new THREE.MeshPhysicalMaterial({ color: lin(f.back), metalness: 0, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1 })
    };
    return MATS[name];
  }
  function screenMaterial(tex) {
    var m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    m.onBeforeCompile = function (sh) {      // slight negative LOD bias keeps text crisp when minified
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',
        THREE.ShaderChunk.map_fragment.replace('texture2D( map, vUv )', 'texture2D( map, vUv, -0.5 )'));
    };
    m.customProgramCacheKey = function () { return 'sv-screen-bias'; };
    return m;
  }
  function screenTexture(c) {
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = maxAniso;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    return t;
  }

  /* soft textures for contact shadows and glows */
  var TEX = {};
  function radialTex() {
    if (TEX.radial) return TEX.radial;
    var c = cv(256, 256), g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    [[0, 1], [0.18, 0.86], [0.38, 0.55], [0.58, 0.25], [0.78, 0.07], [1, 0]].forEach(function (s) { gr.addColorStop(s[0], 'rgba(255,255,255,' + s[1] + ')'); });
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    return (TEX.radial = new THREE.CanvasTexture(c));
  }
  function rectTex() {                       // blurred rounded rectangle (phone-shaped glow / footprint)
    if (TEX.rect) return TEX.rect;
    var c = cv(256, 448), g = c.getContext('2d');
    g.shadowColor = '#FFFFFF'; g.shadowBlur = 46; g.shadowOffsetX = 1000; g.fillStyle = '#FFFFFF';
    rrPath(g, 52 - 1000, 52, 152, 344, 30); g.fill();
    return (TEX.rect = new THREE.CanvasTexture(c));
  }
  function softPanelTex() {
    var c = cv(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 10, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    var t = new THREE.CanvasTexture(c); return t;
  }
  function softMesh(tex, color, opacity) {
    var m = new THREE.MeshBasicMaterial({ map: tex, color: lin(color), transparent: true, depthWrite: false, opacity: opacity, toneMapped: false });
    return new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
  }

  /* ───────────── studio environment (PMREM from emissive softboxes) ───────────── */
  function buildEnv() {
    var s = new THREE.Scene(), trash = [];
    var gc = cv(4, 256), g = gc.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#B4B8BC'); gr.addColorStop(0.42, '#80858A'); gr.addColorStop(0.52, '#55595D'); gr.addColorStop(0.62, '#2B2E31'); gr.addColorStop(1, '#0E0F11');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    var gt = new THREE.CanvasTexture(gc); gt.encoding = THREE.sRGBEncoding;
    var dome = new THREE.Mesh(new THREE.SphereGeometry(80, 32, 24), new THREE.MeshBasicMaterial({ map: gt, side: THREE.BackSide }));
    s.add(dome); trash.push(dome.geometry, dome.material, gt);
    var pt = softPanelTex(); trash.push(pt);
    function panel(w, h, x, y, z, I) {
      var m = new THREE.MeshBasicMaterial({ map: pt, side: THREE.DoubleSide, transparent: true, depthWrite: false });
      m.color.setScalar(I);
      var p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      p.position.set(x, y, z); p.lookAt(0, 0, 0); s.add(p); trash.push(p.geometry, m);
    }
    panel(20, 13, -16, 13, 14, 3.4);   // large soft key, top-left
    panel(3, 30, 20, 1, 4, 7);         // long strip at right: the edge highlight
    panel(2.4, 24, -20, 0, 5, 2.6);    // thinner strip at left
    panel(26, 8, 0, 22, 2, 2.6);       // overhead
    panel(42, 22, -8, 12, 38, 1.5);    // big front diffuser: the soft sheen on the glass
    panel(3, 20, 15, 2, -15, 2.4);     // rims behind
    panel(3, 20, -15, 2, -15, 1.8);
    panel(30, 6, 0, -12, 20, 0.35);    // dim fill from below-front
    var pm = new THREE.PMREMGenerator(renderer);
    var rt = pm.fromScene(s, 0.035, 0.1, 300);
    pm.dispose();
    trash.forEach(function (o) { o.dispose(); });
    return rt.texture;
  }

  /* ───────────── renderer ───────────── */
  function ensureRenderer() {
    if (renderer) return true;
    if (failed) return false;
    try {
      canvas = document.createElement('canvas');
      canvas.className = 'sv3d-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText = 'display:block;width:100%;height:100%;';
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      failed = true; renderer = null;
      if (window.console) console.warn('SV3D: WebGL unavailable', e);
      return false;
    }
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.physicallyCorrectLights = true;
    maxAniso = renderer.capabilities.getMaxAnisotropy();
    env = buildEnv();
    api.renderer = renderer; api.env = env;
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); stop(); }, false);
    canvas.addEventListener('webglcontextrestored', function () {
      env = buildEnv(); api.env = env;
      Object.keys(built).forEach(function (k) {
        built[k].inst.scene.environment = env;
        built[k].phones.forEach(function (p) { p._dirty(); });
      });
      if (current) restart();
    }, false);
    return true;
  }

  /* ───────────── phones ───────────── */
  var scratch = [];                           // LRU of full-size screen renders for crossfades
  function cached(id, t) {
    var anim = window.SVScreens && SVScreens.isAnimated(id), key = id + '@' + (anim ? t.toFixed(3) : 0);
    for (var i = 0; i < scratch.length; i++) if (scratch[i].key === key) { scratch.unshift(scratch.splice(i, 1)[0]); return scratch[0].c; }
    var e = scratch.length >= 3 ? scratch.pop() : { c: cv(SW, SH) };
    var g = e.c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    SVScreens.draw(id, g, t); e.key = key; scratch.unshift(e);
    return e.c;
  }
  function makePhone(opts) {
    opts = opts || {};
    ensureRenderer();
    var G = geometry(), S = sharedMats(), M = finishMats(opts.finish || 'natural');
    var root = new THREE.Group(); root.rotation.order = 'YXZ';
    var body = new THREE.Group(); root.add(body); body.scale.setScalar(opts.scale || 1);
    function add(geo, mat, ro) { var m = new THREE.Mesh(geo, mat); if (ro) m.renderOrder = ro; body.add(m); return m; }
    add(G.frame, M.frame); add(G.edge, S.edge); add(G.cap, S.cap);
    var sc = cv(SW, SH), tex = screenTexture(sc), smat = screenMaterial(tex);
    add(G.display, smat); add(G.island, S.island); add(G.lens, S.lens);
    add(G.top, S.top, 2);
    add(G.back, M.back); add(G.plat, M.plat);
    var px = PW / 2 - 0.36 - 1.85, py = PH / 2 - 0.36 - 1.85, zb = -DZ - 0.105;
    [[0.84, 0.84], [0.84, -0.84], [-0.78, 0]].forEach(function (o) {
      var r = add(G.ring, M.frame); r.position.set(px + o[0], py + o[1], zb - 0.08);
      var lg = add(G.lensGlass, S.lensGlass); lg.position.set(px + o[0], py + o[1], zb - 0.162);
    });
    var fl = add(G.dot, S.flash); fl.position.set(px - 0.95, py + 1.12, zb - 0.002);
    var ld = add(G.dot, S.lensGlass); ld.position.set(px - 0.95, py - 1.12, zb - 0.002);
    var top = PH / 2;
    add(G.btnS, M.frame).position.set(-PW / 2 + 0.012, top - 2.9, 0);
    add(G.btnL, M.frame).position.set(-PW / 2 + 0.012, top - 4.4, 0);
    add(G.btnL, M.frame).position.set(-PW / 2 + 0.012, top - 5.75, 0);
    add(G.btnP, M.frame).position.set(PW / 2 - 0.012, top - 4.9, 0);

    var st = { id: opts.screen || null, delay: opts.delay || 0, t0: 0, from: null, fadeAt: 0, fade: 0, list: null, now: 0, key: '' };
    var init = { id: st.id, delay: st.delay };
    function sstate(t) {
      if (st.list) {
        var L = st.list, n = L.ids.length, u = t - L.offset, P = L.hold + L.fade;
        if (u < 0) return { a: L.ids[0], ta: Math.max(0, t), b: null };
        var k = Math.floor(u / P), r = u - k * P, a = L.ids[k % n];
        if (r < L.hold) return { a: a, ta: r, b: null };
        return { a: a, ta: r, b: L.ids[(k + 1) % n], tb: r - L.hold, k: ease((r - L.hold) / L.fade) };
      }
      var tl = Math.max(0, t - st.t0 - st.delay);
      if (st.from && st.fade > 0 && t - st.fadeAt < st.fade) return { a: st.from, ta: 99, b: st.id, tb: tl, k: ease((t - st.fadeAt) / st.fade) };
      return { a: st.id, ta: tl, b: null };
    }
    function q(id, t) { return window.SVScreens && SVScreens.isAnimated(id) ? Math.min(t, SVScreens.duration(id)).toFixed(3) : '0'; }
    root._tick = function (t) {
      st.now = t;
      if (!screensReady || !window.SVScreens) return;
      var s = sstate(t);
      if (!s.a) return;
      var key = s.a + ':' + q(s.a, s.ta) + (s.b ? '|' + s.b + ':' + q(s.b, s.tb) + ':' + s.k.toFixed(3) : '');
      if (key === st.key) return;
      st.key = key;
      var g = sc.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
      if (!s.b) SVScreens.draw(s.a, g, s.ta);
      else {
        g.drawImage(cached(s.a, s.ta), 0, 0);
        g.globalAlpha = s.k; g.drawImage(cached(s.b, s.tb), 0, 0); g.globalAlpha = 1;
      }
      tex.needsUpdate = true;
    };
    root._reset = function () { st.id = init.id; st.delay = init.delay; st.t0 = 0; st.from = null; st.fade = 0; st.key = st.list ? '' : st.key; };
    root._dirty = function () { st.key = ''; };
    root._dispose = function () { tex.dispose(); smat.dispose(); sc.width = sc.height = 0; };
    root.setScreen = function (id, fade, delay) {
      st.from = fade > 0 ? (sstate(st.now).b || sstate(st.now).a) : null;
      st.id = id; st.fade = fade || 0; st.fadeAt = st.now; st.t0 = st.now; st.delay = delay || 0; st.list = null;
    };
    root.playlist = function (ids, hold, fade, offset) {
      st.list = { ids: ids, hold: hold || 3.5, fade: fade == null ? 0.6 : fade, offset: offset || 0 };
      st.key = '';
    };
    root.screenMat = smat;
    root.screenTex = tex;
    root.body = body;
    root.userData.size = { w: PW * (opts.scale || 1), h: PH * (opts.scale || 1) };
    if (building) building.phones.push(root);
    return root;
  }
  SV3D.makePhone = makePhone;

  var sharedTex = {};
  function screenTex(id) {
    ensureRenderer();
    var e = sharedTex[id];
    if (!e) e = sharedTex[id] = { c: cv(SW, SH), key: '', id: id };
    if (!e.tex) e.tex = screenTexture(e.c);
    if (building && building.shared.indexOf(e) < 0) building.shared.push(e);
    return e.tex;
  }
  function tickShared(e, t) {
    if (!screensReady || !window.SVScreens) return;
    var anim = SVScreens.isAnimated(e.id), tt = anim ? Math.min(t, SVScreens.duration(e.id)) : 0, key = e.id + tt.toFixed(3);
    if (key === e.key) return;
    e.key = key;
    var g = e.c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    SVScreens.draw(e.id, g, tt); e.tex.needsUpdate = true;
  }

  /* ───────────── scene manager ───────────── */
  function register(name, factory) {
    if (typeof factory !== 'function') return;
    registry[name] = factory;
    if (pendingEl && pendingEl.getAttribute('data-gl') === name) { var el = pendingEl; pendingEl = null; activate(el); }
  }
  SV3D.register = register;

  function build(name) {
    building = { phones: [], shared: [] };
    var inst;
    try { inst = registry[name](api); } finally { var b = building; building = null; }
    inst.scene.environment = inst.scene.environment || env;
    var entry = { name: name, inst: inst, phones: b.phones, shared: b.shared, used: performance.now(), w: 0, h: 0 };
    built[name] = entry;
    evict();
    return entry;
  }
  function evict() {
    var names = Object.keys(built);
    while (names.length > MAX_BUILT) {
      names.sort(function (a, b) { return built[a].used - built[b].used; });
      var victim = names.filter(function (n) { return !current || current.name !== n; })[0];
      if (!victim) return;
      var e = built[victim];
      try { if (e.inst.dispose) e.inst.dispose(); } catch (err) { /* keep going */ }
      e.phones.forEach(function (p) { p._dispose(); });
      delete built[victim];
      names = Object.keys(built);
    }
  }
  function slideOf(el) { return (el.closest && el.closest('.slide')) || el.parentNode; }
  function isActive(slide) { return slide && slide.classList.contains('active'); }

  function activate(el) {
    if (disabled) return;
    var name = el.getAttribute('data-gl');
    if (!registry[name] || !screensReady) { pendingEl = el; return; }
    if (!ensureRenderer()) return;
    if (current && current.el !== el) ghost(current.el);
    var entry = built[name] || build(name);
    entry.used = performance.now();
    var g = el.querySelector('.sv3d-ghost'); if (g) g.remove();
    if (canvas.parentNode !== el) el.appendChild(canvas);
    current = { el: el, slide: slideOf(el), name: name, entry: entry };
    if (window.__sceneReplays && window.__sceneReplays.indexOf(replay) < 0) window.__sceneReplays.push(replay);
    restart();
    schedulePrewarm(current.slide);
  }
  function restart() {
    if (!current) return;
    current.entry.phones.forEach(function (p) { p._reset(); });
    t0 = performance.now(); last = t0; opacityNow = -1;
    if (still || seekT != null) { renderStill(); return; }
    setOpacity(0);
    start();
  }
  function replay() { if (current && isActive(current.slide)) restart(); }
  function start() { if (!raf && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  function setOpacity(o) { if (o !== opacityNow) { opacityNow = o; canvas.style.opacity = o >= 1 ? '' : String(o); } }

  function measure() {
    var e = current.entry, r = current.el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var bw = Math.max(1, Math.round(r.width * dpr)), bh = Math.max(1, Math.round(r.height * dpr));
    var cap = Math.sqrt((4096 * 4096) / (bw * bh));
    if (cap < 1) { bw = Math.floor(bw * cap); bh = Math.floor(bh * cap); }
    if (bw !== bufW || bh !== bufH) { renderer.setSize(bw, bh, false); bufW = bw; bufH = bh; }
    if (Math.abs(r.width - e.w) > 0.5 || Math.abs(r.height - e.h) > 0.5) {
      e.w = r.width; e.h = r.height;
      e.inst.resize(r.width, r.height);
    }
    return true;
  }
  function step(t, dt) {
    var e = current.entry;
    if (!measure()) return false;
    if (!still && seekT == null) {
      var k = 1 - Math.exp(-dt * 3);
      pointer.x += (pointer.tx - pointer.x) * k; pointer.y += (pointer.ty - pointer.y) * k;
    }
    api.clock.t = t;
    e.inst.update(t, dt);
    for (var i = 0; i < e.phones.length; i++) e.phones[i]._tick(t);
    for (i = 0; i < e.shared.length; i++) tickShared(e.shared[i], t);
    renderer.render(e.inst.scene, e.inst.camera);
    return true;
  }
  function frame(now) {
    raf = 0;
    if (!current || !isActive(current.slide) || document.hidden) return;
    raf = requestAnimationFrame(frame);
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    var t = (now - t0) / 1000;
    if (step(t, dt)) setOpacity(Math.min(1, 1 - Math.pow(1 - clamp01(t / 0.55), 2)));
  }
  function renderStill() {
    stop();
    var intro = seekT != null ? seekT : (+current.entry.inst.intro || 0);
    pointer.x = pointer.y = 0;
    setOpacity(1);
    var t = intro;
    if (!step(t, 0)) { requestAnimationFrame(function () { if (current) step(t, 0); }); }
  }
  function ghost(el) {                         // keep the outgoing slide's last frame while it fades
    if (!current || !bufW) return;
    try {
      var e = current.entry;
      renderer.render(e.inst.scene, e.inst.camera);
      if (!ghostCv) { ghostCv = cv(1, 1); ghostCv.className = 'sv3d-ghost'; ghostCv.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none;'; }
      ghostCv.width = bufW; ghostCv.height = bufH;
      ghostCv.getContext('2d').drawImage(canvas, 0, 0);
      ghostCv.style.opacity = canvas.style.opacity;
      el.appendChild(ghostCv);
    } catch (err) { /* ghost is a nicety only */ }
  }

  function next3D(slide) {
    var all = [].slice.call(document.querySelectorAll('.gl[data-gl]')), slides = [].slice.call(document.querySelectorAll('.slide'));
    var idx = slides.indexOf(slide);
    for (var i = 0; i < all.length; i++) { var s = slideOf(all[i]); if (slides.indexOf(s) > idx) return all[i].getAttribute('data-gl'); }
    return null;
  }
  function schedulePrewarm(slide) {
    clearTimeout(pwTimer);
    if (still || !screensReady) return;
    pwTimer = setTimeout(function () {
      var name = next3D(slide);
      if (!name || built[name] || !registry[name] || !ensureRenderer()) return;
      try {
        var e = build(name);
        e.phones.forEach(function (p) { p._tick(0); });
        renderer.compile(e.inst.scene, e.inst.camera);
        if (renderer.initTexture) e.phones.forEach(function (p) { renderer.initTexture(p.screenTex); });
      } catch (err) { /* warm-up is optional */ }
    }, 1400);
  }

  function onClass(slide, wasActive) {
    var on = isActive(slide);
    if (on === wasActive) return;
    var el = slide.querySelector('.gl[data-gl]');
    if (on) { if (el) activate(el); else schedulePrewarm(slide); }
    else if (current && current.slide === slide) stop();
  }

  SV3D.start = function () {
    if (started) return;
    started = true;
    if (/[?&]view=(presenter|overview)\b/.test(location.search)) { disabled = true; return; }
    if (!THREE || !window.WebGLRenderingContext) { disabled = true; return; }
    still = /[?&](export|still)\b/.test(location.search) ||
      !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    params.still = still;
    window.__sceneReplays = window.__sceneReplays || [];
    window.__sceneReplays.push(replay);
    var slides = [].slice.call(document.querySelectorAll('.slide'));
    [].forEach.call(document.querySelectorAll('.gl[data-gl]'), function (el) { var s = slideOf(el); if (s && slides.indexOf(s) < 0) slides.push(s); });
    var mo = new MutationObserver(function (list) {
      list.forEach(function (m) { onClass(m.target, /(^|\s)active(\s|$)/.test(m.oldValue || '')); });
    });
    slides.forEach(function (s) { mo.observe(s, { attributes: true, attributeFilter: ['class'], attributeOldValue: true }); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { hiddenAt = performance.now(); stop(); }
      else if (current && isActive(current.slide) && !still && seekT == null) { if (hiddenAt) t0 += performance.now() - hiddenAt; hiddenAt = 0; start(); }
    });
    function remeasure() { if (current && (still || seekT != null) && isActive(current.slide)) requestAnimationFrame(function () { if (current) step(seekT != null ? seekT : +current.entry.inst.intro || 0, 0); }); }
    window.addEventListener('resize', remeasure);
    document.addEventListener('fullscreenchange', remeasure);
    window.addEventListener('pointermove', function (e) {
      pointer.tx = Math.max(-1, Math.min(1, e.clientX / innerWidth * 2 - 1));
      pointer.ty = Math.max(-1, Math.min(1, e.clientY / innerHeight * 2 - 1));
    }, { passive: true });
    var go = function () {
      screensReady = true;
      var el = pendingEl; pendingEl = null;
      if (!el) { var a = document.querySelector('.slide.active .gl[data-gl]'); if (a) el = a; }
      if (el && isActive(slideOf(el))) activate(el);
      else { var s = document.querySelector('.slide.active'); if (s) schedulePrewarm(s); }
    };
    if (window.SVScreens && SVScreens.ready) SVScreens.ready().then(go, go); else go();
  };
  /* Debug hooks for the lab: freeze the active scene at time t (null resumes). */
  SV3D._seek = function (t) { seekT = t == null ? null : +t; if (current) { if (seekT == null) restart(); else renderStill(); } };
  SV3D._info = function () { return { current: current && current.name, built: Object.keys(built), buffer: [bufW, bufH], still: still }; };

  /* ───────────── scene kit ───────────── */
  var LIGHT_KEY = [-7, 11, 10], LIGHT_RIM = [10, 4, -7];
  function base(fov) {
    var scene = new THREE.Scene();
    scene.environment = env;
    var cam = new THREE.PerspectiveCamera(fov || 24, 1, 4, 400);
    var rig = new THREE.Group(); scene.add(rig);
    var key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.fromArray(LIGHT_KEY); scene.add(key);
    var rim = new THREE.DirectionalLight(0xffffff, 0.7); rim.position.fromArray(LIGHT_RIM); scene.add(rim);
    return { scene: scene, cam: cam, rig: rig };
  }
  /* Place the camera; if the box is narrower than designed, pull back so nothing crops. */
  function frameCam(cam, w, h, c) {
    var aspect = w / Math.max(1, h), k = Math.max(1, c.aspect / aspect);
    cam.aspect = aspect;
    var p = c.cam, tg = c.target;
    cam.position.set(tg[0] + (p[0] - tg[0]) * k, tg[1] + (p[1] - tg[1]) * k, tg[2] + (p[2] - tg[2]) * k);
    cam.lookAt(tg[0], tg[1], tg[2]);
    cam.updateProjectionMatrix();
  }
  /* Intro spring (rise ~6% of the phone height while turning into place) plus the resting float. */
  function pose(p, c, t) {
    var u = spring(t - c.delay, c.dur || 1.6), k = 1 - u, f = c.from || {};
    var fa = smooth(c.delay + (c.dur || 1.6) * 0.45, c.delay + (c.dur || 1.6) + 0.9, t);
    var s = c.scale || 1, ph = c.ph || 0;
    var bob = fa * 0.008 * PH * s * Math.sin(TAU * t / (c.tb || 6) + ph);
    var yaw = fa * 0.026 * Math.sin(TAU * t / (c.ty || 6.8) + ph * 1.7 + 1);
    var roll = fa * 0.006 * Math.sin(TAU * t / (c.tr || 5.3) + ph * 0.6 + 2);
    p.position.set(c.x + k * (f.dx || 0), c.y + k * (f.dy == null ? -0.06 * PH * s : f.dy) + bob, c.z + k * (f.dz || 0));
    p.rotation.set((c.rx || 0) + k * (f.rx == null ? 0.1 : f.rx), (c.ry || 0) + k * (f.ry || 0) + yaw, (c.rz || 0) + k * (f.rz || 0) + roll);
  }
  var V = null;
  function groundShadow(sh, p, ground, s, strength) {
    var hgt = p.position.y - PH * s / 2 - ground, soft = clamp01(hgt / 4);
    sh.position.set(p.position.x + 0.25, ground, p.position.z - 0.15);
    sh.rotation.set(-Math.PI / 2, 0, p.rotation.y);
    sh.scale.set(PW * s * (1.25 + soft * 0.5), 2.0 + soft * 1.6, 1);
    sh.material.opacity = (strength || 0.34) * (1 - soft * 0.55);
  }
  function floatScene(c) {
    return function (api) {
      var S = base(c.fov), list = [];
      c.phones.forEach(function (pc) {
        var p = api.makePhone({ finish: pc.finish, screen: pc.screen, scale: pc.scale, delay: pc.sdelay });
        if (pc.list) p.playlist(pc.list, pc.hold, pc.fade, pc.offset);
        if (pc.dim) p.screenMat.color.setScalar(pc.dim);
        S.rig.add(p);
        var sh = softMesh(radialTex(), '#0B1612', 0.3); S.rig.add(sh);
        list.push({ p: p, c: pc, sh: sh });
      });
      return {
        scene: S.scene, camera: S.cam, intro: c.intro,
        resize: function (w, h) { frameCam(S.cam, w, h, c); },
        update: function (t) {
          S.rig.rotation.set(pointer.y * 0.045, pointer.x * 0.07, 0);
          list.forEach(function (o) {
            pose(o.p, o.c, t);
            if (o.c.turn) o.p.rotation.y += o.c.turn(t);
            groundShadow(o.sh, o.p, c.ground, o.c.scale || 1, o.c.shadow);
          });
        },
        dispose: function () { list.forEach(function (o) { o.sh.geometry.dispose(); o.sh.material.dispose(); }); }
      };
    };
  }

  /* ───────────── the seven scenes ───────────── */
  var G0 = -PH / 2 - 1.7;
  register('cover', floatScene({
    fov: 24, aspect: 1000 / 1080, cam: [0.8, 1.5, 60.5], target: [1.15, -0.2, 0], ground: G0, intro: 8.0,
    phones: [
      { finish: 'natural', screen: 'svb-reader', x: -5.0, y: -0.5, z: -2.2, ry: 0.42, rz: 0.05, delay: 0, dur: 1.6, from: { ry: 0.38, dx: -0.6 }, ph: 0.4, tb: 6.4 },
      { finish: 'white', screen: 'yv-reader', sdelay: 1.0, x: 7.2, y: -0.5, z: -2.2, ry: -0.42, rz: -0.05, delay: 0.36, dur: 1.6, from: { ry: -0.38, dx: 0.6 }, ph: 2.2, tb: 5.6 },
      { finish: 'black', screen: 'onb-voice', x: 1.1, y: 0.2, z: 1.8, scale: 1.04, delay: 0.18, dur: 1.7, from: { ry: 0.28 }, ph: 1.3, tb: 6.9 }
    ]
  }));

  register('twoApps', floatScene({
    fov: 24, aspect: 1, cam: [0, 1.0, 46.5], target: [0, 0, 0], ground: G0, intro: 1.8,
    phones: [
      { finish: 'natural', screen: 'svb-discover', list: ['svb-discover', 'svb-source-jesus', 'svb-reader', 'svb-sphere-family', 'svb-book-genesis'], hold: 3.5, fade: 0.6, offset: 1.8,
        x: -4.35, y: -0.35, z: 0, ry: 0.36, rz: 0.015, delay: 0, dur: 1.6, from: { ry: 0.4 }, ph: 0.2, tb: 6.2 },
      { finish: 'black', screen: 'onb-365', list: ['onb-365', 'tog-reader-births', 'tog-plan-goodnews', 'onb-cast'], hold: 3.5, fade: 0.6, offset: 3.85,
        x: 4.35, y: 0.35, z: 0, ry: -0.36, rz: -0.015, delay: 0.2, dur: 1.6, from: { ry: -0.4 }, ph: 1.9, tb: 5.4 }
    ]
  }));

  register('tour', floatScene({
    fov: 24, aspect: 0.76, cam: [0, 0.6, 46], target: [0, 0, 0], ground: G0, intro: 1.6,
    phones: [{
      finish: 'black', screen: 'onb-voice', list: ['onb-voice', 'onb-friends', 'tog-reader-gabriel', 'onb-cast', 'tog-plan-goodnews', 'onb-habit', 'onb-save'],
      hold: 3.0, fade: 0.6, offset: 1.6, x: 0, y: 0, z: 0, ry: -0.3, rx: 0.02, delay: 0, dur: 1.6, from: { ry: -0.45 }, ph: 0.8,
      turn: function (t) { return 0.28 * smooth(1.2, 4.5, t) * Math.sin(TAU * (t - 1.2) / 15); }
    }]
  }));

  register('yvVoices', floatScene({
    fov: 24, aspect: 0.76, cam: [0, 0.4, 44], target: [0, 0, 0], ground: G0, intro: 7.8,
    phones: [{ finish: 'white', screen: 'yv-reader', sdelay: 0.8, x: 0, y: 0, z: 0, ry: -0.07, rx: 0.015, delay: 0, dur: 1.5, from: { ry: -0.3 }, ph: 0.5, tb: 6.6 }]
  }));

  register('context', floatScene({
    fov: 24, aspect: 0.76, cam: [0, 0.8, 50], target: [0.4, 0.2, 0], ground: G0 - 0.4, intro: 1.82,
    phones: [
      { finish: 'black', screen: 'yv-search', dim: 0.66, x: 3.7, y: 1.6, z: -6.0, ry: -0.2, rz: -0.01, delay: 0, dur: 1.6, from: { ry: -0.3 }, ph: 2.4, tb: 6.8, shadow: 0.2 },
      { finish: 'natural', screen: 'yv-verse', x: -1.4, y: -0.8, z: 2.2, ry: 0.13, delay: 0.22, dur: 1.6, from: { ry: 0.36 }, ph: 0.7, tb: 5.8 }
    ]
  }));

  register('plans', floatScene({
    fov: 24, aspect: 0.76, cam: [0, 0.8, 50], target: [-0.4, 0.2, 0], ground: G0 - 0.4, intro: 1.82,
    phones: [
      { finish: 'natural', screen: 'tog-plan-goodnews', dim: 0.8, x: -3.7, y: 1.6, z: -6.0, ry: 0.2, rz: 0.01, delay: 0, dur: 1.6, from: { ry: 0.3 }, ph: 1.6, tb: 6.4, shadow: 0.2 },
      { finish: 'blue', screen: 'yv-plan', x: 1.4, y: -0.8, z: 2.2, ry: -0.13, delay: 0.22, dur: 1.6, from: { ry: -0.36 }, ph: 0.3, tb: 5.9 }
    ]
  }));

  /* together: four phones propped round a table, one per voice; a reading pulse follows Genesis 22. */
  register('together', function (api) {
    var S = base(18), C = { aspect: 1400 / 600, cam: [0, 12.5, 58], target: [0, 0.3, -0.6] };
    var roles = [['yv-together-narr', '#3A4550', 'natural'], ['yv-together-god', '#C0261A', 'black'],
      ['yv-together-main', '#0E6B4C', 'white'], ['yv-together-else', '#1D46A8', 'blue']];
    var X = [-11.3, -3.78, 3.78, 11.3], Z = [-2.1, 0.35, 0.35, -2.1], RY = [0.2, 0.065, -0.065, -0.2];
    var LEAN = -0.5, TABLE = -6.6, CY = TABLE + (PH / 2) * Math.cos(LEAN) + DZ * Math.sin(-LEAN);
    var gen = (window.SV_DATA && SV_DATA.passages && SV_DATA.passages.gen22) || [];
    var map = { black: 0, red: 1, green: 2, blue: 3 }, seq = gen.slice(0, 19).map(function (b) { return map[b.color] || 0; });
    if (!seq.length) seq = [0, 1, 0, 2, 0, 2, 1];
    var STEP = 1.1, REST = 2, START = 2.1, items = [], tmp = new THREE.Vector3();
    roles.forEach(function (r, i) {
      var p = api.makePhone({ finish: r[2], screen: r[0] });
      S.rig.add(p);
      var glow = softMesh(rectTex(), r[1], 0.2);
      glow.scale.set(PW * 1.62, PH * 1.32, 1); glow.position.z = -0.55; glow.renderOrder = -1;
      p.body.add(glow);
      var foot = softMesh(rectTex(), '#0B1612', 0.22); foot.rotation.order = 'YXZ'; S.rig.add(foot);
      var contact = softMesh(radialTex(), '#0B1612', 0.42); S.rig.add(contact);
      var spill = softMesh(radialTex(), r[1], 0); S.rig.add(spill);
      items.push({ p: p, glow: glow, foot: foot, contact: contact, spill: spill, i: i,
        c: { x: X[i], y: CY, z: Z[i], rx: LEAN, ry: RY[i], delay: i * 0.2, dur: 1.3, from: { dz: 7, dy: -1.2, rx: 0.32, ry: RY[i] * -0.6 }, ph: i * 1.4, tb: 5.5 + i * 0.4 } });
    });
    function act(i, t) {
      var u = t - START;
      if (u < 0) return 0;
      var n = seq.length + REST, a = 0, k = Math.floor(u / STEP);
      for (var j = k - 1; j <= k; j++) {
        if (j < 0) continue;
        var idx = j % n, tau = u - j * STEP;
        if (idx < seq.length && seq[idx] === i) a = Math.max(a, smooth(0, 0.28, tau) * (1 - smooth(STEP, STEP + 0.5, tau)));
      }
      return a;
    }
    return {
      scene: S.scene, camera: S.cam, intro: START,
      resize: function (w, h) { frameCam(S.cam, w, h, C); },
      update: function (t) {
        S.rig.rotation.set(pointer.y * 0.03, pointer.x * 0.06, 0);
        items.forEach(function (o) {
          var a = act(o.i, t), p = o.p;
          pose(p, o.c, t);
          p.position.y += 0.22 * a - 0.008 * PH * Math.sin(TAU * t / o.c.tb + o.c.ph) * smooth(1.5, 2.5, t) * 0.75;
          p.position.z += 0.3 * a;
          p.screenMat.color.setScalar(0.86 + 0.14 * a);
          var intro = smooth(o.c.delay + 0.4, o.c.delay + 1.4, t);
          o.glow.material.opacity = intro * (0.2 + 0.75 * a);
          o.glow.scale.set(PW * (1.66 + 0.1 * a), PH * (1.33 + 0.05 * a), 1);
          tmp.set(0, -PH / 2, 0).applyEuler(p.rotation).add(p.position);
          o.contact.position.set(tmp.x + 0.2, TABLE + 0.01, tmp.z - 0.25);
          o.contact.rotation.set(-Math.PI / 2, 0, p.rotation.y);
          var lift = clamp01((tmp.y - TABLE) / 1.5);
          o.contact.scale.set(PW * 1.18, 1.3 + lift, 1);
          o.contact.material.opacity = intro * 0.5 * (1 - lift * 0.7);
          o.foot.position.set(p.position.x + 0.35, TABLE + 0.005, p.position.z - 0.6);
          o.foot.rotation.set(-Math.PI / 2, p.rotation.y, 0);
          o.foot.scale.set(PW * 1.2, PH * Math.sin(-LEAN) * 1.25 + 1.5, 1);
          o.foot.material.opacity = intro * 0.2;
          o.spill.position.set(tmp.x, TABLE + 0.015, tmp.z + 1.4);
          o.spill.rotation.set(-Math.PI / 2, 0, p.rotation.y);
          o.spill.scale.set(PW * 1.9, 4.2, 1);
          o.spill.material.opacity = intro * 0.42 * a;
        });
      },
      dispose: function () {
        items.forEach(function (o) { [o.glow, o.foot, o.contact, o.spill].forEach(function (m) { m.geometry.dispose(); m.material.dispose(); }); });
      }
    };
  });

  /* Pick up scenes that registered before this file loaded (constellation.js pushes [name, factory]). */
  (function () {
    var q = window.__svPendingScenes;
    var arr = Array.isArray(q) ? q : [];
    arr.forEach(function (e) { if (e) register(e[0], e[1]); });
    arr.length = 0;
    arr.push = function () { for (var i = 0; i < arguments.length; i++) if (arguments[i]) register(arguments[i][0], arguments[i][1]); return 0; };
    window.__svPendingScenes = arr;
  })();
})();
