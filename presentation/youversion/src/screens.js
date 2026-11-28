/* SourceView phone screens · window.SVScreens
   Canvas 2D screens at native iPhone resolution (1170 × 2532).
   Photo screens are the real app captures in window.SV_IMG with a clean 9:41 status bar.
   Code screens rebuild the SourceView Together onboarding and the Bible-app concepts,
   using the exact NLT text in window.SV_DATA.passages.
   SVScreens.draw(id, ctx, t) paints screen `id` at time t (seconds) into a W × H context. */
(function () {
  'use strict';
  var W = 1170, H = 2532, SB = 141, PI = Math.PI, TAU = PI * 2;
  var C = {
    bg: '#F3F5F2', surf: '#FFFFFF', ink: '#101619', mute: '#5E6B70', hair: '#DFE5E0',
    narr: '#3A4550', divine: '#C0261A', acc: '#0E6B4C', chor: '#1D46A8',
    divFill: '#FBEDEB', prinFill: '#E9F4EF', chorFill: '#EBEFFA', narrFill: '#EEF1F3',
    cream: '#F2EAE0', thread: '#B4C0B8', soft: '#8B9398', field: '#F1F3F1'
  };
  var SANS = "Manrope, -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif";
  var SYS = "-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif";
  var DIDOT = "Didot, 'Bodoni Moda', 'Bodoni 72', Georgia, serif";
  var BOOK = "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif";
  var EMOJI = "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
  var INK = { black: C.narr, red: C.divine, green: C.acc, blue: C.chor };
  var FILL = { black: C.narrFill, red: C.divFill, green: C.prinFill, blue: C.chorFill };

  var PHOTOS = ['tog-mini-studies', 'tog-plan-goodnews', 'tog-plan-beginning', 'tog-your-plans',
    'tog-follow-david', 'tog-reader-gabriel', 'tog-reader-births', 'svb-reader', 'svb-discover',
    'svb-source-jesus', 'svb-sphere-family', 'svb-book-genesis'];
  var IS_PHOTO = {};
  PHOTOS.forEach(function (id) { IS_PHOTO[id] = 1; });
  var IMG = {}, BAND = {};
  var FADE = { 'tog-reader-gabriel': 60 };   // softens a bubble scrolled under the status bar
  var DUR = { 'yv-reader': 7 };
  var A0 = 1;                                 // caller's globalAlpha (crossfades)
  var MC = {}, WC = {}, LAYOUT = {};          // measure, wrap and layout caches

  function P() { return (window.SV_DATA && window.SV_DATA.passages) || {}; }

  /* ───────────── drawing helpers ───────────── */
  function al(c, a) { c.globalAlpha = A0 * (a == null ? 1 : a); }
  function F(c, w, s, fam) { c.font = w + ' ' + s + 'px ' + (fam || SANS); }
  var HAS_LS = (function () {
    try { return 'letterSpacing' in document.createElement('canvas').getContext('2d'); } catch (e) { return false; }
  })();
  function ls(c, px) { if (HAS_LS) c.letterSpacing = px + 'px'; }
  function mw(c, s) {
    var k = c.font + '|' + (HAS_LS ? c.letterSpacing : '') + '|' + s, v = MC[k];
    if (v == null) { v = c.measureText(s).width; MC[k] = v; }
    return v;
  }
  function size(c) { var m = /([\d.]+)px/.exec(c.font); return m ? +m[1] : 16; }
  function trackW(c, s, em) {
    var px = em * size(c), w = 0;
    for (var i = 0; i < s.length; i++) w += mw(c, s[i]);
    return w + px * (s.length - 1);
  }
  function track(c, s, x, y, em, align) {
    var px = em * size(c), tot = trackW(c, s, em);
    var sx = align === 'right' ? x - tot : align === 'center' ? x - tot / 2 : x;
    var ta = c.textAlign; c.textAlign = 'left';
    for (var i = 0; i < s.length; i++) { if (s[i] !== ' ') c.fillText(s[i], sx, y); sx += mw(c, s[i]) + px; }
    c.textAlign = ta;
    return tot;
  }
  function rr(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); }
  function wrap(c, text, maxW) {
    var k = c.font + '|' + maxW + '|' + text;
    if (WC[k]) return WC[k];
    var words = text.split(' '), lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var t = cur ? cur + ' ' + words[i] : words[i];
      if (cur && mw(c, t) > maxW) { lines.push(cur); cur = words[i]; } else cur = t;
    }
    if (cur) lines.push(cur);
    return (WC[k] = lines);
  }
  function para(c, text, x, y, maxW, lh, align) {
    var L = wrap(c, text, maxW), ta = c.textAlign;
    c.textAlign = align || 'left';
    for (var i = 0; i < L.length; i++) c.fillText(L[i], x, y + i * lh);
    c.textAlign = ta;
    return L.length;
  }
  function rgb(h) { h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(a, b, k) {
    var A = rgb(a), B = rgb(b);
    return 'rgb(' + Math.round(A[0] + (B[0] - A[0]) * k) + ',' + Math.round(A[1] + (B[1] - A[1]) * k) + ',' + Math.round(A[2] + (B[2] - A[2]) * k) + ')';
  }
  function rgba(h, a) { var v = rgb(h); return 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + a + ')'; }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(a, b, x) { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); }
  function easeOut(x) { x = clamp01(x); return 1 - Math.pow(1 - x, 3); }
  function springIn(u, dur) {            // damped spring 0 → 1, exactly 1 from `dur`
    if (u <= 0) return 0;
    if (u >= dur) return 1;
    var z = 0.62, w = 4.6 / (z * dur), wd = w * Math.sqrt(1 - z * z);
    var s = 1 - Math.exp(-z * w * u) * (Math.cos(wd * u) + (z * w / wd) * Math.sin(wd * u));
    var k = smooth(dur * 0.7, dur, u);
    return s + (1 - s) * k;
  }
  function shadow(c, col, blur, oy) { c.shadowColor = col; c.shadowBlur = blur; c.shadowOffsetX = 0; c.shadowOffsetY = oy || 0; }
  function noShadow(c) { c.shadowColor = 'rgba(0,0,0,0)'; c.shadowBlur = 0; c.shadowOffsetY = 0; }
  function radial(c, x, y, r, stops) {
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    c.fillStyle = g;
  }

  /* ───────────── iOS chrome ───────────── */
  function statusBar(c, dark) {
    var col = dark === false ? '#FFFFFF' : '#000000';
    c.save(); al(c, 1);
    c.fillStyle = col; c.strokeStyle = col;
    F(c, 600, 51, SYS); c.textAlign = 'center'; c.fillText('9:41', 190, 95);
    var hs = [14, 20, 27, 35];
    for (var i = 0; i < 4; i++) { rr(c, 855 + i * 15, 95 - hs[i], 10.5, hs[i], 3); c.fill(); }
    var ax = 958, ay = 95;
    c.beginPath(); c.moveTo(ax, ay); c.arc(ax, ay - 1, 13.5, -PI * 0.75, -PI * 0.25); c.closePath(); c.fill();
    c.lineWidth = 8.5; c.lineCap = 'round';
    c.beginPath(); c.arc(ax, ay, 26, -PI * 0.71, -PI * 0.29); c.stroke();
    c.beginPath(); c.arc(ax, ay, 39, -PI * 0.72, -PI * 0.28); c.stroke();
    rr(c, 1006, 58, 72, 37, 11.5); c.fill();
    al(c, 0.4); rr(c, 1082, 70, 5.5, 13, 2.5); c.fill();
    c.restore();
  }
  function homeBar(c, dark) {
    c.save(); al(c, dark === false ? 0.9 : 0.85);
    c.fillStyle = dark === false ? '#FFFFFF' : '#000000';
    rr(c, 384, 2493, 402, 15, 7.5); c.fill();
    c.restore();
  }

  /* ───────────── photo screens ───────────── */
  function photo(c, id) {
    var img = IMG[id], band = BAND[id] || rgb(C.bg);
    if (img) c.drawImage(img, 0, 0, W, H);
    else { c.fillStyle = C.bg; c.fillRect(0, 0, W, H); }
    var bc = 'rgb(' + band.join(',') + ')';
    c.fillStyle = bc; c.fillRect(0, 0, W, SB);
    if (FADE[id]) {
      var g = c.createLinearGradient(0, SB, 0, SB + FADE[id]);
      g.addColorStop(0, bc); g.addColorStop(1, 'rgba(' + band.join(',') + ',0)');
      c.fillStyle = g; c.fillRect(0, SB, W, FADE[id]);
    }
    var lum = (0.299 * band[0] + 0.587 * band[1] + 0.114 * band[2]) / 255;
    statusBar(c, lum > 0.5);
    homeBar(c, true);
  }

  /* ───────────── SourceView Together onboarding ───────────── */
  var ONB_DOTS = 6;
  function onboarding(c, page, title, body, button) {
    c.fillStyle = C.bg; c.fillRect(0, 0, W, H);
    statusBar(c, true);
    F(c, 500, 40); c.fillStyle = C.mute; c.textAlign = 'right'; c.fillText('Skip', 1086, 244); c.textAlign = 'left';
    F(c, 800, 80); ls(c, -1.6); c.fillStyle = C.ink;
    var T = wrap(c, title, 1002), y = 392;
    for (var i = 0; i < T.length; i++) c.fillText(T[i], 84, y + i * 90);
    ls(c, 0);
    y += (T.length - 1) * 90 + 92;
    F(c, 400, 44); c.fillStyle = C.mute;
    var n = para(c, body, 84, y, 1002, 64);
    var top = Math.max(680, y + (n - 1) * 64 + 72), bot = 2128;
    var g = c.createLinearGradient(84, top, 1086, bot);
    g.addColorStop(0, '#DCE5E0'); g.addColorStop(1, '#ECEDEA');
    c.fillStyle = g; rr(c, 84, top, 1002, bot - top, 48); c.fill();
    var tot = 48 + (ONB_DOTS - 1) * 14 + (ONB_DOTS - 1) * 18, x = 585 - tot / 2;
    for (i = 0; i < ONB_DOTS; i++) {
      if (i === page) { c.fillStyle = C.acc; rr(c, x, 2178, 48, 18, 9); c.fill(); x += 66; }
      else { c.fillStyle = '#C9D1CC'; circ(c, x + 7, 2187, 7); c.fill(); x += 32; }
    }
    c.fillStyle = C.acc; rr(c, 84, 2238, 1002, 140, 44); c.fill();
    F(c, 700, 36); c.fillStyle = '#FFFFFF'; track(c, button, 585, 2321, 0.25, 'center');
    homeBar(c, true);
    return { x: 84, y: top, w: 1002, h: bot - top };
  }
  function card(c, x, y, w, h, r, fill) {
    c.save(); shadow(c, 'rgba(16,22,25,0.07)', 36, 10);
    c.fillStyle = fill || C.surf; rr(c, x, y, w, h, r); c.fill();
    c.restore();
  }
  function square(c, x, y, s, r, stroke, fill, lw) {
    c.fillStyle = fill; rr(c, x, y, s, s, r); c.fill();
    c.lineWidth = lw; c.strokeStyle = stroke; rr(c, x + lw / 2, y + lw / 2, s - lw, s - lw, r - lw / 2); c.stroke();
  }
  /* A speech bubble in the app's style. o: x|right, y, maxW, text, ink, fill, stroke, sw, size, lh, font */
  function bubble(c, o) {
    F(c, o.weight || 500, o.size, o.font);
    var px = o.padX || 36, py = o.padY || 28, L = wrap(c, o.text, o.maxW - 2 * px), tw = 0;
    for (var i = 0; i < L.length; i++) tw = Math.max(tw, mw(c, L[i]));
    var bw = Math.ceil(tw + 2 * px), bh = Math.round(2 * py + o.size + (L.length - 1) * o.lh);
    var x = o.right != null ? o.right - bw : o.x;
    c.fillStyle = o.fill; rr(c, x, o.y, bw, bh, o.r || 40); c.fill();
    if (o.stroke) { c.lineWidth = o.sw || 3; c.strokeStyle = o.stroke; rr(c, x + c.lineWidth / 2, o.y + c.lineWidth / 2, bw - c.lineWidth, bh - c.lineWidth, (o.r || 40) - c.lineWidth / 2); c.stroke(); }
    c.fillStyle = o.ink;
    for (i = 0; i < L.length; i++) c.fillText(L[i], x + px, o.y + py + o.size * 0.8 + i * o.lh);
    return { x: x, y: o.y, w: bw, h: bh };
  }
  function label(c, s, x, y, col, align, sz) {
    F(c, 700, sz || 25); c.fillStyle = col; return track(c, s.toUpperCase(), x, y, 0.16, align);
  }
  function badge(c, x, y, e) {
    c.save(); shadow(c, 'rgba(16,22,25,0.16)', 18, 5);
    c.fillStyle = '#FFFFFF'; circ(c, x, y, 40); c.fill(); noShadow(c);
    c.lineWidth = 2; c.strokeStyle = C.hair; circ(c, x, y, 40); c.stroke();
    c.font = '46px ' + EMOJI; c.textAlign = 'center'; c.fillStyle = C.ink; c.fillText(e, x, y + 16);
    c.restore();
  }
  function person(c, x, y, s, col) {
    c.fillStyle = col;
    circ(c, x, y - s * 0.22, s * 0.2); c.fill();
    c.beginPath(); c.ellipse(x, y + s * 0.3, s * 0.34, s * 0.24, 0, PI, TAU); c.closePath(); c.fill();
  }

  function onb365(c) {
    var p = onboarding(c, 0, 'The Bible, told as 365 stories',
      'Not chapters and verses. Stories with beginnings and endings — one a day for a year, or whenever you like.', 'NEXT');
    var cw = p.w - 128, ch = 830, cx = p.x + 64, cy = p.y + Math.round((p.h - ch) / 2);
    card(c, cx, cy, cw, ch, 40);
    c.save(); rr(c, cx, cy, cw, ch, 40); c.clip();
    var x0 = cx + 66, xn = cx + 156, r = 45, ny = [cy + 222, cy + 418, cy + 614], y1 = cy + 60, y2 = ny[2] + 92;
    c.strokeStyle = C.thread; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x0, cy - 10); c.lineTo(x0, y1);
    c.arcTo(x0, y1 + r, x0 + r, y1 + r, r); c.arcTo(xn, y1 + r, xn, y1 + 2 * r, r);
    c.lineTo(xn, y2); c.arcTo(xn, y2 + r, xn - r, y2 + r, r); c.arcTo(x0, y2 + r, x0, y2 + 2 * r, r);
    c.lineTo(x0, cy + ch + 10); c.stroke();
    var items = [['God Creates', 'GEN 1:1-2:25 · 6 MIN'], ['People Sin', 'GEN 3:1-5:32 · 8 MIN'], ['The Flood', 'GEN 6:1-9:29 · 10 MIN']];
    for (var i = 0; i < 3; i++) {
      if (i === 0) {
        c.fillStyle = C.acc; circ(c, xn, ny[i], 25); c.fill();
        c.lineWidth = 5; c.strokeStyle = '#0A4D37'; circ(c, xn, ny[i], 25); c.stroke();
      } else {
        c.fillStyle = C.surf; circ(c, xn, ny[i], 20); c.fill();
        c.lineWidth = 6; c.strokeStyle = C.thread; circ(c, xn, ny[i], 20); c.stroke();
      }
      F(c, 600, 46); c.fillStyle = C.ink; c.fillText(items[i][0], xn + 62, ny[i] + 14);
      F(c, 500, 32); c.fillStyle = C.mute; track(c, items[i][1], xn + 62, ny[i] + 70, 0.12);
    }
    c.restore();
  }

  function onbVoice(c) {
    var p = onboarding(c, 1, 'Everyone has a voice',
      'Every word is coloured by who said it. The narrator tells the story. God speaks in red. The people in it speak in their own colours.', 'NEXT');
    var x = p.x + 60, w = p.w - 120, y = p.y + Math.max(56, Math.round((p.h - 1150) / 2));
    var rows = [[C.narr, C.surf, 'Narrator', 'tells the story'], [C.divine, C.divFill, 'God', 'God, Jesus, the Spirit'],
      [C.acc, C.prinFill, 'Main characters', 'the people the story follows'],
      [C.chor, C.chorFill, 'Everyone else', 'every other voice, down to a single blind beggar']];
    for (var i = 0; i < 4; i++) {
      var ry = y + i * 118;
      square(c, x, ry, 46, 13, rows[i][0], rows[i][1], 4);
      F(c, 700, 38); c.fillStyle = C.ink; c.fillText(rows[i][2], x + 76, ry + 34);
      F(c, 400, 32); c.fillStyle = C.mute; c.fillText(rows[i][3], x + 76, ry + 80);
    }
    y += 4 * 118 + 52;
    c.fillStyle = 'rgba(16,22,25,0.08)'; c.fillRect(x, y, w, 2);
    y += 74;
    label(c, 'The Narrator', x + 6, y, C.ink);
    var b = bubble(c, { x: x, y: y + 22, maxW: w - 150, text: 'Some time later, God tested Abraham’s faith.', ink: C.narr, fill: C.surf, stroke: 'rgba(16,22,25,0.06)', sw: 2, size: 40, lh: 56 });
    y = b.y + b.h + 64;
    label(c, 'God', x + 6, y, C.divine);
    b = bubble(c, { x: x, y: y + 22, maxW: w, text: '“Abraham!”', ink: C.divine, fill: C.divFill, stroke: C.divine, sw: 3, size: 40, lh: 56 });
    y = b.y + b.h + 64;
    label(c, 'Abraham', x + w - 6, y, C.acc, 'right');
    bubble(c, { right: x + w, y: y + 22, maxW: w, text: '“Here I am.”', ink: C.acc, fill: C.prinFill, stroke: C.acc, sw: 3, size: 40, lh: 56 });
  }

  function onbFriends(c) {
    var p = onboarding(c, 2, 'Read it with three friends',
      "One person takes each colour and you read it out loud together. That's it — no setup, no codes. Works just as well on your own.", 'NEXT');
    var x = p.x + 56, w = p.w - 112, y = p.y + Math.max(70, Math.round((p.h - 800) / 2));
    F(c, 800, 62); ls(c, -1); c.fillStyle = C.ink; c.fillText("Abraham's Faith Tested", x, y + 50); ls(c, 0);
    F(c, 600, 28); c.fillStyle = C.mute; track(c, '008 · GEN 20:1-23:20 · 10 MIN', x, y + 112, 0.12);
    var fr = [[0.55, C.narr], [0.15, C.divine], [0.12, C.acc], [0.18, C.chor]], bx = x, bw = w - 18;
    for (var i = 0; i < 4; i++) { c.fillStyle = fr[i][1]; rr(c, bx, y + 154, bw * fr[i][0], 14, 7); c.fill(); bx += bw * fr[i][0] + 6; }
    F(c, 400, 36); c.fillStyle = C.mute; c.fillText('Four parts — take one to read in your group', x, y + 270);
    var cy = y + 322, chh = 204;
    card(c, x, cy, w, chh, 40);
    var sq = [[C.narr, C.surf], [C.divine, C.divFill], [C.acc, C.prinFill], [C.chor, C.chorFill]];
    for (i = 0; i < 4; i++) square(c, x + 38 + i * 142, cy + 38, 120, 30, sq[i][0], sq[i][1], 4);
    F(c, 800, 31); c.fillStyle = C.ink; track(c, '5 VOICES', x + w - 92, cy + 109, 0.16, 'right');
    c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = C.ink;
    c.beginPath(); c.moveTo(x + w - 70, cy + 88); c.lineTo(x + w - 55, cy + 103); c.lineTo(x + w - 40, cy + 88); c.stroke();
    var parts = [['The Narrator', ' 1191', C.narr], [' · God', ' 315', C.divine], [' · Abraham', ' 252', C.acc], [' · Sarah', ' 62', C.acc], [' · Isaac', ' 17', C.acc]];
    var lx = x, ly = cy + chh + 74;
    for (i = 0; i < parts.length; i++) {
      F(c, 700, 31); var nw = mw(c, parts[i][0]); F(c, 500, 31); var vw = mw(c, parts[i][1]);
      if (lx + nw + vw > x + w) { lx = x; ly += 48; parts[i][0] = parts[i][0].replace(/^ · /, ''); F(c, 700, 31); nw = mw(c, parts[i][0]); }
      F(c, 700, 31); c.fillStyle = C.ink; c.fillText(parts[i][0], lx, ly); lx += nw;
      F(c, 500, 31); c.fillStyle = C.mute; c.fillText(parts[i][1], lx, ly); lx += vw;
    }
    F(c, 700, 26); c.fillStyle = C.mute; track(c, 'FOUR VOICES · FOUR READERS', x + w / 2, ly + 116, 0.18, 'center');
  }

  function ring(c, x, y, r, lw, frac, col, trackCol) {
    c.lineWidth = lw; c.lineCap = 'round';
    c.strokeStyle = trackCol; circ(c, x, y, r); c.stroke();
    c.strokeStyle = col; c.beginPath(); c.arc(x, y, r, -PI / 2, -PI / 2 + TAU * frac); c.stroke();
  }
  function onbHabit(c) {
    var p = onboarding(c, 3, 'Make it a habit',
      'Pick a plan or read whenever you like — either way your streak follows your calendar, and every story ends with something worth discussing.', 'NEXT');
    var x = p.x + 56, w = p.w - 112, y = p.y + Math.max(60, Math.round((p.h - 960) / 2));
    var R = [['42', '/ 365', 'STORIES', C.acc, 42 / 365], ['128', '/ 774', 'VOICES MET', C.chor, 128 / 774], ['12', 'Days', 'STREAK', C.acc, 0.82]];
    for (var i = 0; i < 3; i++) {
      var rx = x + w * (i * 2 + 1) / 6, ry = y + 128;
      ring(c, rx, ry, 116, 10, R[i][4], R[i][3], 'rgba(16,22,25,0.08)');
      F(c, 800, 64); c.fillStyle = C.ink; c.textAlign = 'center'; c.fillText(R[i][0], rx, ry + 12);
      F(c, 500, 30); c.fillStyle = C.mute; c.fillText(R[i][1], rx, ry + 56); c.textAlign = 'left';
      F(c, 700, 25); c.fillStyle = C.mute; track(c, R[i][2], rx, ry + 186, 0.16, 'center');
    }
    var cy = y + 400, chh = 260;
    card(c, x, cy, w, chh, 40);
    F(c, 500, 32); c.fillStyle = C.mute; c.fillText('Your plan', x + 52, cy + 78);
    F(c, 700, 50); c.fillStyle = C.ink; c.fillText('The Beginning', x + 52, cy + 146);
    F(c, 500, 32); c.fillStyle = C.mute; c.fillText('24/68 stories', x + 52, cy + 204);
    var gx = x + w - 140, gy = cy + chh / 2;
    ring(c, gx, gy, 78, 12, 0.35, C.acc, 'rgba(14,107,76,0.12)');
    F(c, 800, 38); c.fillStyle = C.ink; c.textAlign = 'center'; c.fillText('35%', gx, gy + 6);
    F(c, 500, 24); c.fillStyle = C.mute; c.fillText('24/68', gx, gy + 40); c.textAlign = 'left';
    var hy = cy + chh + 82;
    c.fillStyle = 'rgba(16,22,25,0.1)'; c.fillRect(x, hy, w, 2);
    F(c, 700, 25); c.fillStyle = C.acc; track(c, 'TALK ABOUT IT', x, hy + 82, 0.18);
    F(c, 'italic 400', 46, BOOK); c.fillStyle = C.ink; para(c, 'Was Abraham right to trust, even when it made no sense?', x, hy + 160, w, 64);
  }

  function onbCast(c) {
    var p = onboarding(c, 4, 'Every voice has a page',
      "Tap any name to see who they spoke with most, their longest speech, and every story they're in — across all 774 voices.", 'NEXT');
    var x = p.x, y = p.y, w = p.w, h = p.h;
    c.save();
    shadow(c, 'rgba(6,40,28,0.28)', 44, 16);
    var g = c.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#11785A'); g.addColorStop(0.55, C.acc); g.addColorStop(1, '#0A563D');
    c.fillStyle = g; rr(c, x, y, w, h, 48); c.fill(); noShadow(c);
    rr(c, x, y, w, h, 48); c.clip();
    radial(c, x + w * 0.85, y + h * 0.08, w * 0.9, [[0, 'rgba(255,255,255,0.10)'], [1, 'rgba(255,255,255,0)']]);
    c.fillRect(x, y, w, h);
    var px = x + 66, pw = w - 132, cr = 'rgba(242,234,224,';
    var top = y + Math.max(80, Math.round((h - 880) / 2));
    F(c, 700, 25); c.fillStyle = cr + '0.82)'; track(c, 'MAIN CHARACTER · 004 OF 769', px, top, 0.18);
    F(c, 600, 190, DIDOT); ls(c, -3); c.fillStyle = C.cream; c.fillText('David', px - 6, top + 210); ls(c, 0);
    F(c, 500, 44); c.fillStyle = '#FFFFFF';
    var n = para(c, '29,139 words across 348 turns, in 34 of the 365 stories.', px, top + 310, pw, 62);
    var sy = top + 310 + (n - 1) * 62 + 120;
    F(c, 700, 24); c.fillStyle = cr + '0.72)'; track(c, 'SPOKE WITH', px, sy, 0.2);
    var ay = sy + 88;
    c.fillStyle = C.divine; circ(c, px + 38, ay, 38); c.fill();
    c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,0.35)'; circ(c, px + 38, ay, 38); c.stroke();
    person(c, px + 38, ay + 2, 52, '#FFFFFF');
    F(c, 600, 42); c.fillStyle = '#FFFFFF'; c.fillText('God', px + 100, ay + 15);
    c.fillStyle = 'rgba(242,234,224,0.22)'; rr(c, px + pw - 250, ay - 4, 160, 8, 4); c.fill();
    c.fillStyle = C.cream; rr(c, px + pw - 250, ay - 4, 132, 8, 4); c.fill();
    F(c, 700, 40); c.fillStyle = C.cream; c.textAlign = 'right'; c.fillText('28', px + pw, ay + 14); c.textAlign = 'left';
    var hy = ay + 86;
    c.fillStyle = cr + '0.28)'; c.fillRect(px, hy, pw, 2);
    F(c, 700, 24); c.fillStyle = cr + '0.72)'; track(c, 'LONGEST SINGLE SPEECH', px, hy + 78, 0.2);
    F(c, 400, 84, DIDOT); c.fillStyle = C.cream; c.fillText('1,522 words', px - 2, hy + 178);
    F(c, 500, 36); c.fillStyle = 'rgba(255,255,255,0.82)'; c.fillText('Book 4: God our Deliverer', px, hy + 240);
    c.restore();
  }

  function onbSave(c) {
    var p = onboarding(c, 5, 'Save, note, and share',
      'Press and hold any verse to react, write a note, or share it. Everything stays on that verse so you can find it again.', 'START READING');
    var x = p.x + 56, w = p.w - 112, y = p.y + Math.max(80, Math.round((p.h - 760) / 2));
    var meta = "Abraham's Faith Tested · Gen 20:1-23:20";
    var lw = label(c, 'God', x + 6, y, C.divine);
    F(c, 500, 28); c.fillStyle = C.mute; c.fillText(meta, x + lw + 34, y);
    var b = bubble(c, { x: x, y: y + 26, maxW: w - 40, text: '“Take your son, your only son—yes, Isaac, whom you love so much—and go to the land of Moriah. Go and sacrifice him as a burnt offering on one of the mountains, which I will show you.”', ink: C.divine, fill: C.divFill, stroke: C.divine, sw: 3, size: 39, lh: 56 });
    badge(c, b.x + b.w - 18, b.y + 4, '🙏');
    y = b.y + b.h + 62;
    c.fillStyle = 'rgba(94,107,112,0.45)'; rr(c, x + 8, y - 34, 5, 44, 2.5); c.fill();
    F(c, 'italic 500', 34); c.fillStyle = C.mute; c.fillText('The hardest sentence…', x + 34, y);
    y += 118;
    label(c, 'Abraham', x + w - 6, y, C.acc, 'right');
    F(c, 500, 28); c.fillStyle = C.mute; c.fillText(meta, x + 6, y);
    b = bubble(c, { right: x + w, y: y + 26, maxW: w, text: '“Here I am.”', ink: C.acc, fill: C.prinFill, stroke: C.acc, sw: 3, size: 39, lh: 56 });
    badge(c, b.x + 16, b.y + 4, '❤️');
    y = b.y + b.h + 62;
    c.fillStyle = 'rgba(94,107,112,0.45)'; rr(c, x + w - 13, y - 34, 5, 44, 2.5); c.fill();
    F(c, 'italic 500', 34); c.fillStyle = C.mute; c.textAlign = 'right'; c.fillText('Ready when God called.', x + w - 34, y); c.textAlign = 'left';
  }

  /* ───────────── Bible-app concept chrome ───────────── */
  function icon(c, kind, x, y, col, lw) {
    c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw || 5; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath();
    if (kind === 'home') {
      c.moveTo(x - 27, y - 2); c.lineTo(x, y - 26); c.lineTo(x + 27, y - 2);
      c.moveTo(x - 20, y - 8); c.lineTo(x - 20, y + 24); c.lineTo(x + 20, y + 24); c.lineTo(x + 20, y - 8);
      c.moveTo(x - 6, y + 24); c.lineTo(x - 6, y + 8); c.lineTo(x + 6, y + 8); c.lineTo(x + 6, y + 24);
    } else if (kind === 'bible') {
      c.moveTo(x, y - 16); c.quadraticCurveTo(x - 14, y - 26, x - 30, y - 24); c.lineTo(x - 30, y + 18); c.quadraticCurveTo(x - 14, y + 16, x, y + 26);
      c.quadraticCurveTo(x + 14, y + 16, x + 30, y + 18); c.lineTo(x + 30, y - 24); c.quadraticCurveTo(x + 14, y - 26, x, y - 16); c.lineTo(x, y + 26);
    } else if (kind === 'plans') {
      rr(c, x - 26, y - 22, 52, 48, 9); c.moveTo(x - 26, y - 8); c.lineTo(x + 26, y - 8);
      c.moveTo(x - 13, y - 30); c.lineTo(x - 13, y - 16); c.moveTo(x + 13, y - 30); c.lineTo(x + 13, y - 16);
      c.moveTo(x - 10, y + 8); c.lineTo(x - 2, y + 15); c.lineTo(x + 12, y + 1);
    } else if (kind === 'discover') {
      c.arc(x, y, 27, 0, TAU); c.stroke(); c.beginPath();
      c.moveTo(x + 12, y - 12); c.lineTo(x + 4, y + 4); c.lineTo(x - 12, y + 12); c.lineTo(x - 4, y - 4); c.closePath();
    } else if (kind === 'more') {
      c.stroke(); for (var i = -1; i <= 1; i++) { c.beginPath(); c.arc(x + i * 18, y, 5.5, 0, TAU); c.fill(); }
      c.restore(); return;
    } else if (kind === 'search') {
      c.arc(x - 6, y - 6, 20, 0, TAU); c.moveTo(x + 9, y + 9); c.lineTo(x + 24, y + 24);
    } else if (kind === 'speaker') {
      c.moveTo(x - 26, y - 10); c.lineTo(x - 14, y - 10); c.lineTo(x, y - 24); c.lineTo(x, y + 24); c.lineTo(x - 14, y + 10); c.lineTo(x - 26, y + 10); c.closePath();
      c.moveTo(x + 12, y - 10); c.quadraticCurveTo(x + 20, y, x + 12, y + 10);
      c.moveTo(x + 20, y - 20); c.quadraticCurveTo(x + 34, y, x + 20, y + 20);
    } else if (kind === 'back') {
      c.moveTo(x + 10, y - 22); c.lineTo(x - 12, y); c.lineTo(x + 10, y + 22);
    } else if (kind === 'share') {
      c.moveTo(x, y + 6); c.lineTo(x, y - 28); c.moveTo(x - 13, y - 16); c.lineTo(x, y - 29); c.lineTo(x + 13, y - 16);
      c.moveTo(x - 10, y - 6); c.lineTo(x - 22, y - 6); c.lineTo(x - 22, y + 26); c.lineTo(x + 22, y + 26); c.lineTo(x + 22, y - 6); c.lineTo(x + 10, y - 6);
    }
    c.stroke(); c.restore();
  }
  function topBar(c, book, ver) {
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, W, 304);
    statusBar(c, true);
    F(c, 700, 38); var w1 = mw(c, book) + 80;
    F(c, 700, 33); var w2 = mw(c, ver) + 64;
    var gx = Math.round(585 - (w1 + 16 + w2) / 2), py = 178;
    c.fillStyle = C.field; rr(c, gx, py, w1, 90, 45); c.fill(); rr(c, gx + w1 + 16, py, w2, 90, 45); c.fill();
    c.fillStyle = C.ink; F(c, 700, 38); c.fillText(book, gx + 40, py + 59);
    F(c, 700, 33); c.fillText(ver, gx + w1 + 16 + 32, py + 57);
    icon(c, 'speaker', 104, 223, C.ink, 5);
    icon(c, 'search', 966, 223, C.ink, 5);
    F(c, 600, 44, BOOK); c.fillStyle = C.ink; c.textAlign = 'center'; c.fillText('Aa', 1070, 238); c.textAlign = 'left';
    c.fillStyle = '#ECEEEC'; c.fillRect(0, 302, W, 2);
  }
  var TABS = [['home', 'Home'], ['bible', 'Bible'], ['plans', 'Plans'], ['discover', 'Discover'], ['more', 'More']];
  function tabBar(c, active) {
    var y0 = 2262;
    c.fillStyle = '#FFFFFF'; c.fillRect(0, y0, W, H - y0);
    c.fillStyle = '#E6E9E6'; c.fillRect(0, y0, W, 2);
    for (var i = 0; i < 5; i++) {
      var x = 117 + i * 234, on = i === active, col = on ? C.ink : C.soft;
      icon(c, TABS[i][0], x, 2334, col, on ? 6 : 5);
      F(c, on ? 700 : 600, 27); c.fillStyle = col; c.textAlign = 'center'; c.fillText(TABS[i][1], x, 2418); c.textAlign = 'left';
    }
    homeBar(c, true);
  }

  /* Running Bible text: tokens per block, greedy lines, verse numbers as superscripts.
     Returns lines of runs so colour can change per block without re-flowing. */
  var VRE = /⁽(\d+)⁾|[^\s⁽]+/g;
  function flow(c, blocks, o) {
    F(c, 400, o.size, BOOK); var sp = mw(c, ' ');
    var lines = [], cur = null, x = 0, para = 0;
    function newLine(p) { cur = { runs: [], verses: [], para: para, first: {} }; lines.push(cur); x = 0; if (p) cur.para = para; }
    newLine();
    var prevVerse = false;
    for (var b = 0; b < blocks.length; b++) {
      var toks = blocks[b].text.match(VRE) || [], firstWord = true;
      for (var i = 0; i < toks.length; i++) {
        var m = /^⁽(\d+)⁾$/.exec(toks[i]);
        if (m) {
          var n = +m[1];
          if (o.breaks && o.breaks[n] && (x > 0 || lines.length > 1)) { para++; newLine(true); }
          F(c, 600, o.vsize, SANS); var vw = mw(c, m[1]) + o.vgap;
          F(c, 400, o.size, BOOK);
          var nx = toks[i + 1] && !/^⁽/.test(toks[i + 1]) ? mw(c, toks[i + 1]) : 0;
          var s1 = x > 0 ? sp : 0;
          if (x > 0 && x + s1 + vw + nx > o.w) newLine();
          s1 = x > 0 ? sp : 0;
          cur.verses.push({ x: x + s1, n: m[1] });
          x += s1 + vw; prevVerse = true;
          continue;
        }
        var ww = mw(c, toks[i]), s = x > 0 && !prevVerse ? sp : 0;
        if (x > 0 && x + s + ww > o.w) { newLine(); s = 0; }
        var run = cur.runs[cur.runs.length - 1];
        if (run && run.b === b && !prevVerse && s > 0) { run.text += ' ' + toks[i]; run.w = x + s + ww - run.x; }
        else { run = { b: b, x: x + s, w: ww, text: toks[i] }; cur.runs.push(run); }
        if (firstWord) { cur.first[b] = run.x; firstWord = false; }
        x += s + ww; prevVerse = false;
      }
    }
    return lines;
  }
  function drawRun(c, r, x, y) { c.fillText(r.text, x + r.x, y); }

  /* yv-reader: plain text → red letters → every voice in colour, then the Voices switch. */
  function readerLayout(c) {
    if (LAYOUT.reader) return LAYOUT.reader;
    var blocks = P().mat4 || [];
    var o = { size: 50, vsize: 27, vgap: 9, w: 1010, breaks: { 5: 1, 8: 1, 11: 1 } };
    var lines = flow(c, blocks, o), LH = 78, PG = 34;
    var base = [], y = 520;
    for (var i = 0; i < lines.length; i++) {
      if (i > 0 && lines[i].para !== lines[i - 1].para) y += PG;
      base.push(y); y += LH;
    }
    var tags = [], lastSpeaker = null, lastPara = -1, anchor = 0, endLine = 0;
    for (i = 0; i < lines.length; i++) {
      for (var bk in lines[i].first) {
        var bb = blocks[bk];
        if (bb.color === 'black') continue;
        if (+bk === 5) anchor = i;
        if (bb.speaker !== lastSpeaker || lines[i].para !== lastPara) tags.push({ line: i, x: lines[i].first[bk], b: +bk });
        lastSpeaker = bb.speaker; lastPara = lines[i].para;
      }
      lines[i].runs.forEach(function (r) { if (r.b === 7) endLine = i; });
    }
    var mid = (base[anchor] - 40 + base[endLine]) / 2, shift = Math.min(0, 1300 - mid);
    var tagLine = {};
    tags.forEach(function (t) { tagLine[t.line] = 1; });
    var cum = [], k = 0;
    for (i = 0; i < lines.length; i++) { if (tagLine[i]) k++; cum.push(k); }
    LAYOUT.reader = { blocks: blocks, lines: lines, base: base, shift: shift, tags: tags, cum: cum, anchor: anchor, o: o };
    return LAYOUT.reader;
  }
  function yvReader(c, t) {
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, W, H);
    var L = readerLayout(c), p1 = smooth(1.4, 2.4, t), p2 = smooth(3.2, 4.2, t), p3 = smooth(4.3, 5.1, t);
    var X = 80, blocks = L.blocks;
    c.save(); c.beginPath(); c.rect(0, 304, W, 2262 - 304); c.clip();
    var ya = function (i) { return L.base[i] + L.shift + 34 * p3 * (L.cum[i] - L.cum[L.anchor]); };
    F(c, 700, 54, BOOK); c.fillStyle = C.ink;
    c.fillText('The Temptation of Jesus', X, ya(0) - 118);
    var cols = blocks.map(function (b) {
      if (b.color === 'red') return mix(C.ink, C.divine, p1);
      if (b.color === 'blue') return mix(C.ink, C.chor, p2);
      return mix(C.ink, C.narr, p2);
    });
    for (var i = 0; i < L.lines.length; i++) {
      var ln = L.lines[i], y = ya(i);
      if (y < 250 || y > 2350) continue;
      if (p2 > 0) {
        for (var r = 0; r < ln.runs.length; r++) {
          var run = ln.runs[r];
          if (blocks[run.b].color !== 'blue') continue;
          al(c, p2); c.fillStyle = C.chorFill; rr(c, X + run.x - 10, y - 46, run.w + 20, 64, 12); c.fill();
        }
        al(c, 1);
      }
      F(c, 400, 50, BOOK);
      for (r = 0; r < ln.runs.length; r++) { c.fillStyle = cols[ln.runs[r].b]; drawRun(c, ln.runs[r], X, y); }
      F(c, 600, 27, SANS); c.fillStyle = C.soft;
      for (var v = 0; v < ln.verses.length; v++) c.fillText(ln.verses[v].n, X + ln.verses[v].x, y - 20);
    }
    if (p3 > 0) {
      al(c, p3);
      for (var g = 0; g < L.tags.length; g++) {
        var tg = L.tags[g], bl = blocks[tg.b];
        F(c, 800, 21); c.fillStyle = INK[bl.color];
        track(c, bl.speaker.toUpperCase(), X + tg.x + 2, ya(tg.line) - 54, 0.18);
      }
      al(c, 1);
    }
    c.restore();
    topBar(c, 'Matthew 4', 'NLT');
    tabBar(c, 1);
    var s = springIn(t - 5.2, 1.1);
    if (s > 0) {
      var pw = 620, ph = 120, px = (W - pw) / 2, py = 2104 + (1 - s) * 160;
      al(c, Math.min(1, s * 1.6));
      c.save(); shadow(c, 'rgba(16,22,25,0.18)', 50, 14); c.fillStyle = '#FFFFFF'; rr(c, px, py, pw, ph, 60); c.fill(); c.restore();
      al(c, Math.min(1, s * 1.6));
      c.lineWidth = 2; c.strokeStyle = '#E8EBE8'; rr(c, px + 1, py + 1, pw - 2, ph - 2, 59); c.stroke();
      var dc = [C.narr, C.divine, C.acc, C.chor];
      for (var d = 0; d < 4; d++) { c.fillStyle = dc[d]; circ(c, px + 66 + d * 32, py + ph / 2, 12); c.fill(); }
      F(c, 700, 40); c.fillStyle = C.ink; c.fillText('Voices', px + 210, py + ph / 2 + 14);
      var sx = px + pw - 44 - 108, sy = py + (ph - 64) / 2;
      c.fillStyle = '#34C759'; rr(c, sx, sy, 108, 64, 32); c.fill();
      c.save(); shadow(c, 'rgba(0,0,0,0.2)', 8, 3); c.fillStyle = '#FFFFFF'; circ(c, sx + 108 - 32, sy + 32, 27); c.fill(); c.restore();
      al(c, 1);
    }
  }

  /* yv-together-*: the same story as a script, one reader's voice lit. */
  var ROLE = {
    narr: { key: 'black', name: 'The Narrator' }, god: { key: 'red', name: 'God' },
    main: { key: 'green', name: 'Main characters' }, 'else': { key: 'blue', name: 'Everyone else' }
  };
  function scriptLayout(c) {
    if (LAYOUT.script) return LAYOUT.script;
    var blocks = (P().gen22 || []).slice(0, 19), out = [], y = 0;
    var o = { size: 43, vsize: 24, vgap: 8, w: 930 };
    for (var i = 0; i < blocks.length; i++) {
      var lines = flow(c, [blocks[i]], o);
      out.push({ b: blocks[i], lines: lines, y: y });
      y += 46 + lines.length * 62 + 40;
    }
    return (LAYOUT.script = { items: out, o: o });
  }
  function together(role) {
    return function (c) {
      var R = ROLE[role], lit = role === 'else' ? null : R.key;
      c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, W, H);
      var L = scriptLayout(c), X = 120, top = 600;
      c.save(); c.beginPath(); c.rect(0, 520, W, 2262 - 520); c.clip();
      for (var i = 0; i < L.items.length; i++) {
        var it = L.items[i], b = it.b, y = top + it.y, on = b.color === lit;
        if (y > 2300) break;
        var hgt = 46 + it.lines.length * 62;
        if (on) {
          c.fillStyle = FILL[b.color]; rr(c, X - 34, y - 46, 1002 - 2, hgt + 34, 28); c.fill();
          c.fillStyle = INK[b.color]; rr(c, X - 34, y - 46, 8, hgt + 34, 4); c.fill();
        }
        al(c, on ? 1 : 0.35);
        F(c, 800, 23); c.fillStyle = INK[b.color]; track(c, b.speaker.toUpperCase(), X, y, 0.16);
        for (var l = 0; l < it.lines.length; l++) {
          var ln = it.lines[l], ly = y + 62 + l * 62;
          F(c, 400, 43, BOOK); c.fillStyle = INK[b.color];
          for (var r = 0; r < ln.runs.length; r++) drawRun(c, ln.runs[r], X, ly);
          F(c, 600, 24, SANS); c.fillStyle = C.soft;
          for (var v = 0; v < ln.verses.length; v++) c.fillText(ln.verses[v].n, X + ln.verses[v].x, ly - 18);
        }
        al(c, 1);
      }
      c.restore();
      topBar(c, 'Genesis 22', 'NLT');
      var bx = 60, by = 330, bw = 1050, bh = 172, col = INK[R.key];
      c.save();
      if (role === 'else') shadow(c, 'rgba(29,70,168,0.42)', 70, 0);
      else shadow(c, 'rgba(16,22,25,0.08)', 30, 8);
      c.fillStyle = role === 'else' ? C.chorFill : '#FFFFFF'; rr(c, bx, by, bw, bh, 44); c.fill();
      c.restore();
      c.lineWidth = 3; c.strokeStyle = rgba(col, role === 'else' ? 0.55 : 0.28); rr(c, bx + 1.5, by + 1.5, bw - 3, bh - 3, 42.5); c.stroke();
      c.fillStyle = col; circ(c, bx + 58, by + 58, 14); c.fill();
      if (role === 'else') {
        F(c, 800, 38); c.fillStyle = col; c.fillText('Everyone else', bx + 92, by + 72);
        var ew = mw(c, 'Everyone else');
        F(c, 600, 38); c.fillStyle = C.mute; c.fillText(' · waiting for your line', bx + 92 + ew, by + 72);
      } else {
        F(c, 600, 38); c.fillStyle = C.mute; c.fillText('You’re reading: ', bx + 92, by + 72);
        var rw = mw(c, 'You’re reading: ');
        F(c, 800, 38); c.fillStyle = col; c.fillText(R.name, bx + 92 + rw, by + 72);
      }
      var av = [C.narr, C.divine, C.acc, C.chor];
      for (var a = 0; a < 4; a++) {
        var ax = bx + 70 + a * 40, ay = by + 124;
        c.fillStyle = '#FFFFFF'; circ(c, ax, ay, 29); c.fill();
        c.fillStyle = av[a]; circ(c, ax, ay, 25); c.fill();
        person(c, ax, ay + 2, 34, 'rgba(255,255,255,0.92)');
      }
      F(c, 600, 31); c.fillStyle = C.mute; c.fillText('4 reading together', bx + 70 + 3 * 40 + 50, by + 135);
      tabBar(c, 1);
    };
  }

  /* yv-verse: Verse of the Day over a dawn sky, with who said it. */
  var GRAIN = null;
  function grain(c) {
    if (!GRAIN) {
      GRAIN = document.createElement('canvas'); GRAIN.width = GRAIN.height = 160;
      var g = GRAIN.getContext('2d'), d = g.createImageData(160, 160), s = 1234567;
      for (var i = 0; i < d.data.length; i += 4) {
        s = (s * 16807) % 2147483647; var v = 128 + ((s / 2147483647) - 0.5) * 120;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
      }
      g.putImageData(d, 0, 0);
    }
    return GRAIN;
  }
  function ridge(c, y0, amp, seeds, top, fillTop, fillBot, h) {
    c.beginPath(); c.moveTo(0, h);
    for (var x = 0; x <= W; x += 10) {
      var y = y0 - amp * (0.55 * Math.sin(x * seeds[0] + seeds[1]) + 0.3 * Math.sin(x * seeds[2] + seeds[3]) + 0.15 * Math.abs(Math.sin(x * seeds[4] + 1.7)));
      c.lineTo(x, y);
    }
    c.lineTo(W, h); c.closePath();
    var g = c.createLinearGradient(0, top, 0, h); g.addColorStop(0, fillTop); g.addColorStop(1, fillBot);
    c.fillStyle = g; c.fill();
  }
  function yvVerse(c) {
    var P0 = P(), v = P0.ps91_11 || { ref: 'Psalm 91:11', text: '' }, h = 1393;
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, W, H);
    var g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0A1430'); g.addColorStop(0.3, '#1B3261'); g.addColorStop(0.55, '#5D5683');
    g.addColorStop(0.74, '#C9806C'); g.addColorStop(0.88, '#F2AE6C'); g.addColorStop(1, '#FBD196');
    c.fillStyle = g; c.fillRect(0, 0, W, h);
    radial(c, 300, 180, 760, [[0, 'rgba(110,140,235,0.22)'], [1, 'rgba(110,140,235,0)']]); c.fillRect(0, 0, W, h);
    radial(c, 760, h * 0.9, 820, [[0, 'rgba(255,240,205,0.95)'], [0.12, 'rgba(255,220,160,0.7)'], [0.4, 'rgba(255,180,120,0.25)'], [1, 'rgba(255,160,110,0)']]);
    c.fillRect(0, 0, W, h);
    ridge(c, h * 0.82, 70, [0.006, 0.4, 0.017, 2.1, 0.031], h * 0.7, 'rgba(118,92,128,0.62)', 'rgba(150,104,112,0.5)', h);
    radial(c, 760, h * 0.92, 600, [[0, 'rgba(255,214,160,0.45)'], [1, 'rgba(255,214,160,0)']]); c.fillRect(0, h * 0.6, W, h * 0.4);
    ridge(c, h * 0.93, 60, [0.0045, 2.6, 0.013, 0.7, 0.024], h * 0.82, 'rgba(52,40,72,0.9)', 'rgba(32,26,48,0.96)', h);
    c.save(); al(c, 0.07); c.globalCompositeOperation = 'overlay'; c.fillStyle = c.createPattern(grain(c), 'repeat'); c.fillRect(0, 0, W, h); c.restore();
    statusBar(c, false);
    c.fillStyle = 'rgba(255,255,255,0.88)'; F(c, 700, 27); track(c, 'VERSE OF THE DAY', 585, 262, 0.22, 'center');
    c.save(); shadow(c, 'rgba(10,16,40,0.35)', 40, 6);
    F(c, 400, 86, BOOK); c.fillStyle = '#FFFFFF';
    var L = wrap(c, v.text, 940), ty = 560 - (L.length - 1) * 56;
    for (var i = 0; i < L.length; i++) { c.textAlign = 'center'; c.fillText(L[i], 585, ty + i * 112); }
    F(c, 700, 32); c.fillStyle = 'rgba(255,255,255,0.92)'; c.textAlign = 'left';
    track(c, (v.ref + ' NLT').toUpperCase(), 585, ty + (L.length - 1) * 112 + 110, 0.16, 'center');
    c.restore();
    var sy = 1336;
    c.save(); shadow(c, 'rgba(10,16,40,0.25)', 60, -10); c.fillStyle = '#FFFFFF'; rr(c, 0, sy, W, H - sy + 80, 64); c.fill(); c.restore();
    c.fillStyle = '#D9DDD9'; rr(c, 535, sy + 22, 100, 12, 6); c.fill();
    F(c, 800, 62); ls(c, -1); c.fillStyle = C.ink; c.fillText('Who said it?', 84, sy + 160); ls(c, 0);
    var jesus = '';
    (P0.mat4 || []).forEach(function (b) { var m = /‘(You must not test[^’]*)’/.exec(b.text); if (m) jesus = '“' + m[1] + '”'; });
    var rows = [['An unnamed psalmist → all people', 'PSALM 91:11', 'black', SANS], ['Also quoted by Satan → Jesus', 'MATTHEW 4:6', 'blue', SANS],
      [jesus, 'JESUS · MATTHEW 4:7', 'red', BOOK]];
    var ry = sy + 280, tx = 116;
    c.strokeStyle = C.thread; c.lineWidth = 6; c.beginPath(); c.moveTo(tx, ry); c.lineTo(tx, ry + 2 * 212); c.stroke();
    for (i = 0; i < 3; i++) {
      var y = ry + i * 212, col = INK[rows[i][2]], fil = FILL[rows[i][2]], serif = rows[i][3] === BOOK;
      c.fillStyle = '#FFFFFF'; circ(c, tx, y, 22); c.fill();
      c.fillStyle = col; circ(c, tx, y, 15); c.fill();
      F(c, serif ? 'italic 500' : 700, serif ? 36 : 32, rows[i][3]);
      var cw = mw(c, rows[i][0]) + 64, cx = tx + 56;
      c.fillStyle = fil; rr(c, cx, y - 42, cw, 84, 42); c.fill();
      c.lineWidth = 3; c.strokeStyle = col; rr(c, cx + 1.5, y - 40.5, cw - 3, 81, 40.5); c.stroke();
      c.fillStyle = col; c.fillText(rows[i][0], cx + 32, y + 12);
      F(c, 700, 25); c.fillStyle = C.mute; track(c, rows[i][1], cx + 8, y + 96, 0.16);
    }
    tabBar(c, 0);
  }

  /* yv-search: a question answered by who spoke to whom. */
  function chip(c, x, y, text, col, fil, filled) {
    F(c, 700, 30); var w = mw(c, text) + (filled ? 64 : 84);
    c.fillStyle = filled ? col : fil; rr(c, x, y, w, 76, 38); c.fill();
    if (!filled) {
      c.lineWidth = 2.5; c.strokeStyle = col; rr(c, x + 1.25, y + 1.25, w - 2.5, 73.5, 36.75); c.stroke();
      c.fillStyle = col; circ(c, x + 34, y + 38, 8); c.fill();
    }
    c.fillStyle = filled ? '#FFFFFF' : col; c.fillText(text, x + (filled ? 32 : 54), y + 49);
    return w;
  }
  function yvSearch(c) {
    var P0 = P(), rows = P0.jesus_to_peter || [], n = P0.jesus_to_peter_blocks;
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, W, H);
    statusBar(c, true);
    c.fillStyle = C.field; rr(c, 60, 176, 858, 116, 58); c.fill();
    icon(c, 'search', 128, 236, C.soft, 5);
    F(c, 500, 40); c.fillStyle = C.ink; c.fillText('What did Jesus say to Peter?', 172, 248);
    c.fillStyle = C.chor; c.fillRect(172 + mw(c, 'What did Jesus say to Peter?') + 6, 206, 4, 58);
    F(c, 500, 40); c.textAlign = 'right'; c.fillText('Cancel', 1110, 248); c.textAlign = 'left';
    var cx = 60, chips = ['Voices', 'Bible', 'Plans', 'Videos'];
    for (var i = 0; i < chips.length; i++) {
      F(c, 700, 30); var w = mw(c, chips[i]) + 64;
      c.fillStyle = i === 0 ? C.ink : '#FFFFFF'; rr(c, cx, 336, w, 76, 38); c.fill();
      if (i) { c.lineWidth = 2.5; c.strokeStyle = '#DADFDB'; rr(c, cx + 1.25, 337.25, w - 2.5, 73.5, 36.75); c.stroke(); }
      c.fillStyle = i === 0 ? '#FFFFFF' : C.ink; c.fillText(chips[i], cx + 32, 385); cx += w + 18;
    }
    c.fillStyle = '#ECEEEC'; c.fillRect(0, 460, W, 2);
    F(c, 800, 64); ls(c, -1.2); c.fillStyle = C.ink; c.fillText('Jesus → Simon Peter', 84, 584); ls(c, 0);
    var w1 = chip(c, 84, 626, 'Spoken by Jesus', C.divine, C.divFill);
    chip(c, 84 + w1 + 18, 626, 'To Simon Peter', C.acc, C.prinFill);
    F(c, 500, 32); c.fillStyle = C.mute; c.fillText((n || rows.length) + ' passages · in reading order', 84, 776);
    var y = 830;
    for (i = 0; i < rows.length && y < 2180; i++) {
      c.fillStyle = '#ECEEEC'; c.fillRect(84, y, 1002, 2);
      F(c, 700, 25); c.fillStyle = C.mute; track(c, rows[i].ref.toUpperCase(), 84, y + 72, 0.16);
      F(c, 400, 46, BOOK); c.fillStyle = C.divine;
      var k = para(c, rows[i].text, 84, y + 146, 1002, 64);
      y += 146 + (k - 1) * 64 + 64;
    }
    tabBar(c, 3);
  }

  /* yv-plan: a SourceView plan inside the Bible app. */
  function yvPlan(c) {
    var fp = P().family_plan || { title: '', credit: '', days: [], length: 52 }, h = 1050;
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, W, H);
    var g = c.createLinearGradient(0, 0, W, h);
    g.addColorStop(0, '#13805D'); g.addColorStop(0.5, '#0B5E43'); g.addColorStop(1, '#053424');
    c.fillStyle = g; c.fillRect(0, 0, W, h);
    radial(c, 980, 260, 900, [[0, 'rgba(120,235,190,0.28)'], [1, 'rgba(120,235,190,0)']]); c.fillRect(0, 0, W, h);
    radial(c, 120, h, 700, [[0, 'rgba(0,20,14,0.45)'], [1, 'rgba(0,20,14,0)']]); c.fillRect(0, 0, W, h);
    c.save(); al(c, 0.06); c.globalCompositeOperation = 'overlay'; c.fillStyle = c.createPattern(grain(c), 'repeat'); c.fillRect(0, 0, W, h); c.restore();
    statusBar(c, false);
    icon(c, 'back', 96, 222, '#FFFFFF', 6);
    icon(c, 'share', 1074, 226, '#FFFFFF', 5);
    c.save(); shadow(c, 'rgba(0,25,16,0.35)', 40, 12); c.fillStyle = '#FFFFFF'; rr(c, 84, 318, 176, 176, 44); c.fill(); c.restore();
    if (IMG['sourceview-logo']) c.drawImage(IMG['sourceview-logo'], 112, 346, 120, 120);
    F(c, 700, 27); c.fillStyle = 'rgba(255,255,255,0.78)'; track(c, 'READING PLAN · SOURCEVIEW', 84, 590, 0.18);
    F(c, 800, 76); ls(c, -1.5); c.fillStyle = '#FFFFFF';
    var k = para(c, fp.title, 84, 688, 1002, 86); ls(c, 0);
    var y = 688 + (k - 1) * 86 + 82;
    F(c, 700, 36); c.fillStyle = '#FFFFFF'; c.fillText(fp.length + ' days', 84, y);
    F(c, 500, 31); c.fillStyle = 'rgba(255,255,255,0.78)'; para(c, fp.credit, 84, y + 60, 1002, 44);
    c.fillStyle = C.ink; rr(c, 84, 1106, 491, 120, 60); c.fill();
    F(c, 700, 38); c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.fillText('Start plan', 329, 1179);
    c.lineWidth = 3; c.strokeStyle = '#D3D9D5'; rr(c, 596.5, 1107.5, 488, 117, 58.5); c.stroke();
    c.fillStyle = C.ink; c.fillText('Invite friends', 840, 1179); c.textAlign = 'left';
    F(c, 700, 25); c.fillStyle = C.mute; track(c, 'THIS WEEK', 84, 1326, 0.18);
    y = 1370;
    (fp.days || []).forEach(function (d, i) {
      var ry = y + i * 214;
      if (i) { c.fillStyle = '#ECEEEC'; c.fillRect(220, ry - 22, 866, 2); }
      c.fillStyle = i === 0 ? C.prinFill : C.field; rr(c, 84, ry + 8, 104, 104, 30); c.fill();
      F(c, 800, 40); c.fillStyle = i === 0 ? C.acc : C.ink; c.textAlign = 'center'; c.fillText(String(d.n), 136, ry + 75); c.textAlign = 'left';
      F(c, 700, 41); c.fillStyle = C.ink; c.fillText(d.title, 220, ry + 46);
      F(c, 500, 32); c.fillStyle = C.mute; c.fillText(d.ref, 220, ry + 96);
      F(c, 700, 24); var tw = trackW(c, 'VIDEO TEACHING', 0.12) + 92;
      c.fillStyle = C.prinFill; rr(c, 220, ry + 120, tw, 52, 26); c.fill();
      c.fillStyle = C.acc; c.beginPath(); c.moveTo(246, ry + 132); c.lineTo(266, ry + 146); c.lineTo(246, ry + 160); c.closePath(); c.fill();
      track(c, 'VIDEO TEACHING', 282, ry + 155, 0.12);
    });
    tabBar(c, 2);
  }

  /* ───────────── registry, loading, public API ───────────── */
  var CODE = {
    'onb-365': onb365, 'onb-voice': onbVoice, 'onb-friends': onbFriends, 'onb-habit': onbHabit,
    'onb-cast': onbCast, 'onb-save': onbSave, 'yv-reader': yvReader,
    'yv-together-narr': together('narr'), 'yv-together-god': together('god'),
    'yv-together-main': together('main'), 'yv-together-else': together('else'),
    'yv-verse': yvVerse, 'yv-search': yvSearch, 'yv-plan': yvPlan
  };

  function loadImage(id) {
    var src = window.SV_IMG && window.SV_IMG[id];
    if (!src) return Promise.resolve();
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () { IMG[id] = im; res(); };
      im.onerror = function () { res(); };
      im.src = src;
    }).then(function () {
      if (!IMG[id] || !IS_PHOTO[id]) return;
      try {
        var cv = document.createElement('canvas'); cv.width = 24; cv.height = 6;
        var g = cv.getContext('2d');
        g.drawImage(IMG[id], 6, 143, 24, 6, 0, 0, 24, 6);
        var d = g.getImageData(0, 0, 24, 6).data, s = [0, 0, 0];
        for (var i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; }
        var n = d.length / 4;
        BAND[id] = [Math.round(s[0] / n), Math.round(s[1] / n), Math.round(s[2] / n)];
      } catch (e) { /* tainted canvas: keep the default band */ }
    });
  }
  function timeout(p, ms) { return Promise.race([p, new Promise(function (r) { setTimeout(r, ms); })]); }
  var CSS2 = 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap';
  function loadFonts() {
    if (!document.fonts || !window.FontFace) return Promise.resolve();
    var have = false;
    document.fonts.forEach(function (f) { if (/manrope/i.test(f.family)) have = true; });
    var get = have || !window.fetch || location.protocol === 'file:' && !navigator.onLine ? Promise.resolve() :
      fetch(CSS2).then(function (r) { return r.ok ? r.text() : ''; }).then(function (css) {
        var re = /@font-face\s*{([^}]*)}/g, m, all = [];
        while ((m = re.exec(css))) {
          var body = m[1], src = /url\(([^)]+)\)\s*format\(['"]?woff2/.exec(body);
          var wt = /font-weight:\s*([^;]+);/.exec(body), ur = /unicode-range:\s*([^;]+);/.exec(body);
          if (!src || (ur && !/U\+0000-00FF/i.test(ur[1]))) continue;
          var ff = new FontFace('Manrope', 'url(' + src[1] + ')', { weight: wt ? wt[1].trim() : '400', style: 'normal', unicodeRange: ur ? ur[1].trim() : 'U+0000-00FF' });
          document.fonts.add(ff); all.push(ff.load().catch(function () {}));
        }
        return Promise.all(all);
      });
    return timeout(get.then(function () {
      return Promise.all([400, 500, 600, 700, 800].map(function (w) { return document.fonts.load(w + ' 40px Manrope'); }));
    }), 4000).catch(function () {});
  }
  var readyP = null;
  function ready() {
    if (readyP) return readyP;
    var ids = PHOTOS.concat(['sourceview-logo']);
    readyP = Promise.all([Promise.all(ids.map(loadImage)), loadFonts()]).then(function () {
      MC = {}; WC = {}; LAYOUT = {};
    });
    return readyP;
  }
  function draw(id, ctx, t) {
    ctx.save();
    A0 = ctx.globalAlpha;
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    if (HAS_LS) ctx.letterSpacing = '0px';
    try {
      if (IS_PHOTO[id]) photo(ctx, id);
      else if (CODE[id]) CODE[id](ctx, Math.max(0, Math.min(t || 0, DUR[id] || 0)));
      else { ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); statusBar(ctx, true); }
    } finally {
      ctx.restore();
      A0 = 1;
    }
  }

  window.SVScreens = {
    W: W, H: H,
    list: function () { return PHOTOS.concat(Object.keys(CODE)); },
    isAnimated: function (id) { return !!DUR[id]; },
    duration: function (id) { return DUR[id] || 0; },
    ready: ready,
    draw: draw
  };
})();
