// node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './fixture.mjs';

const DR = load('play-director.js');
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const pts = (...ps) => ps.map(([p, w = 1]) => ({ p, w }));









/* ── Task 5: gather layout ── */
import { fixture, realData } from './fixture.mjs';
const castAll = Int32Array.from([0, 1, 2, 3, 4]);
const edgesAll = [0, 1, 2, 3, 4];
const radius = (n) => Math.min(0.9, 0.25 + 0.03 * Math.sqrt(n));
const centroid = (L, n) => [0, 1, 2].map((a) => { let s = 0; for (let i = 0; i < n; i++) s += L[i * 3 + a]; return s / n; });

test('gather: deterministic', () => {
  const D = fixture();
  assert.deepEqual([...DR.gatherLayout(D, castAll, edgesAll)], [...DR.gatherLayout(D, castAll, edgesAll)]);
});

test('gather: fits radius', () => {
  const D = fixture(), L = DR.gatherLayout(D, castAll, edgesAll), c = centroid(L, 5);
  let max = 0;
  for (let i = 0; i < 5; i++) max = Math.max(max, Math.hypot(L[i * 3] - c[0], L[i * 3 + 1] - c[1], L[i * 3 + 2] - c[2]));
  assert.ok(max <= radius(5) + 1e-6, `${max} > ${radius(5)}`);
  assert.ok(max > radius(5) * 0.5, 'should use the space it has');
});

test('gather: keeps orientation', () => {
  const D = fixture(), L = DR.gatherLayout(D, castAll, edgesAll), c = centroid(L, 5);
  assert.ok(L[0 * 3 + 1] > c[1], 'God was highest and should stay above the centroid');
});

test('gather: a single voice sits at its own place', () => {
  const D = fixture(), L = DR.gatherLayout(D, Int32Array.from([1]), []);
  assert.deepEqual([...L].map((x) => +x.toFixed(6)), D.voices[1].p);
});

test('gather: 28 voices under 50 ms', () => {
  const D = realData(), cast = Int32Array.from({ length: 28 }, (_, i) => i), inC = new Set(cast);
  const edges = D.pairs.map((p, e) => (inC.has(p.a) && inC.has(p.b) ? e : -1)).filter((e) => e >= 0);
  DR.gatherLayout(D, cast, edges); // warm up first: the timing is about the layout, not the JIT or a busy machine
  const t0 = performance.now();
  const L = DR.gatherLayout(D, cast, edges);
  assert.ok(performance.now() - t0 < 50);
  assert.ok([...L].every(Number.isFinite));
});

test('gather: never spreads a cast that is already compact', () => {
  const D = fixture();
  D.voices.forEach((v, i) => { v.p = [0.05 * Math.cos(i), 0.05 * Math.sin(i), 0.02 * i]; });
  const L = DR.gatherLayout(D, castAll, edgesAll), c = centroid(L, 5);
  let real = 0, got = 0;
  const rc = centroid(Float32Array.from(D.voices.flatMap((v) => v.p)), 5);
  for (let i = 0; i < 5; i++) {
    real = Math.max(real, Math.hypot(...D.voices[i].p.map((x, a) => x - rc[a])));
    got = Math.max(got, Math.hypot(L[i * 3] - c[0], L[i * 3 + 1] - c[1], L[i * 3 + 2] - c[2]));
  }
  assert.ok(got <= real * 0.8 + 1e-6, `${got} > 0.8 × ${real}`);
});

/* ── camera: turn to see each exchange side-on, and a slow push-in while a speech plays ── */
const viewDot = (th, a, b) => Math.sin(th) * (b[0] - a[0]) + Math.cos(th) * (b[2] - a[2]);

test('broadsideTheta: looks at the exchange side-on', () => {
  const a = [0, 0, 0], b = [1, 0, 0], th = DR.broadsideTheta(a, b, 0);
  near(viewDot(th, a, b), 0, 1e-9);
});

test('broadsideTheta: picks the side nearest the current angle', () => {
  const a = [0, 0, 0], b = [0, 0, 1];      // a line along z: side-on views are at ±π/2
  near(DR.broadsideTheta(a, b, 1.4), Math.PI / 2, 1e-9);
  near(DR.broadsideTheta(a, b, -1.4), -Math.PI / 2, 1e-9);
  near(DR.broadsideTheta(a, b, 1.4 + 2 * Math.PI), Math.PI / 2 + 2 * Math.PI, 1e-9); // stays unwrapped
});

test('broadsideTheta: never swings more than 1.1 rad at once', () => {
  const th = DR.broadsideTheta([0, 0, 0], [0, 0, 1], 0);
  near(Math.abs(th), 1.1, 1e-9);
});

test('broadsideTheta: a vertical exchange keeps the current angle', () => {
  assert.equal(DR.broadsideTheta([0, 0, 0], [0, 1, 0.001], 0.7), 0.7);
});



/* ── keeping the exchange on screen ── */
// a square 1000×1000 view, 90° vertical field (tan = 1), centred, no margins; camera at +z looking at the origin
const SQ = { W: 1000, H: 1000, cx: 500, cy: 500, left: 0, right: 0, top: 0, bottom: 0, fov: 90 };
const fit = (ps, view = SQ, th = 0, ph = Math.PI / 2) => DR.fitDistance(ps, [0, 0, 0], th, ph, view);

test('fitDistance: a point to the side needs the camera far enough back', () => {
  near(fit([[1, 0, 0]]), 1, 1e-9);           // at d = 1 it sits exactly on the right edge
  near(fit([[-2, 0, 0]]), 2, 1e-9);
});

test('fitDistance: depth counts (a point nearer the camera spreads wider)', () => {
  near(fit([[1, 0, 0.5]]), 1.5, 1e-9);
});

test('fitDistance: margins and an off-centre view (captions below) are respected', () => {
  const v = { ...SQ, cy: 400, bottom: 300 }; // centre pushed up 100 px; the bottom 300 px is off limits
  near(fit([[0, -1, 0]], v), 500 / 300, 1e-9); // 400 → 700 px leaves 300 px below the centre
  near(fit([[0, 1, 0]], v), 500 / 400, 1e-9);
});

test('fitDistance: follows the orbit angle', () => {
  // seen from +x (θ = π/2), a point along z is to the side
  near(fit([[0, 0, 1]], SQ, Math.PI / 2), 1, 1e-9);
});

test('fitDistance: never lets a point sit behind the camera', () => {
  assert.ok(fit([[0, 0, 3]]) >= 3.05 - 1e-9);
});


/* ── the anticipating camera: springs and a look-ahead planner ── */
test('spring: critically damped, settles without overshoot, starts gently', () => {
  const s = { x: 0, v: 0 };
  DR.spring(s, 1, 2, 0.016);
  assert.ok(s.x < 0.002, 'first frame moves only a little (no jolt)');
  let max = 0;
  for (let i = 0; i < 600; i++) { DR.spring(s, 1, 2, 0.016); max = Math.max(max, s.x); }
  assert.ok(max <= 1 + 1e-6, `overshot to ${max}`);
  near(s.x, 1, 1e-3);
});

test('spring: a target that jumps mid-move keeps the velocity continuous', () => {
  const s = { x: 0, v: 0 };
  for (let i = 0; i < 30; i++) DR.spring(s, 1, 2, 0.016);
  const v0 = s.v;
  DR.spring(s, -1, 2, 0.016);
  assert.ok(Math.abs(s.v - v0) < 0.2, 'no instant reversal');
});

test('leadWeight: upcoming ramps in, speaking is full, past fades out', () => {
  near(DR.leadWeight(2, 1.8, 1.2), 0);
  near(DR.leadWeight(0, 1.8, 1.2), 1);
  near(DR.leadWeight(0.5, 1.8, 1.2), 1);     // full weight for the last 0.6 s, so the springs arrive in time
  near(DR.leadWeight(1.2, 1.8, 1.2), 0.5);   // halfway through the ramp
  // leadWeight(dt, lead, trail, endedAgo): endedAgo is how long ago the speech finished (≤ 0 while speaking)
  near(DR.leadWeight(-3, 1.8, 1.2, -1), 1);
  near(DR.leadWeight(-3, 1.8, 1.2, 2), 0);
  assert.ok(DR.leadWeight(-3, 1.8, 1.2, 0.6) > 0.3 && DR.leadWeight(-3, 1.8, 1.2, 0.6) < 0.7);
});

/* plan: a fixture world where Moses↔God is near the top and Jesus is far below */
const planView = { W: 1000, H: 800, cx: 500, cy: 300, left: 60, right: 60, top: 70, bottom: 260, fov: 42 };
const planFor = (D, tb, spb = 1) => {
  const idx = Int32Array.from([0, 1, 6]);           // God→Moses, Moses→God, then Jesus→Moses (far)
  const starts = Float64Array.from([0, 1, 2, 3]);   // one base second each
  const pos = Float32Array.from(D.voices.flatMap((v) => v.p));
  return DR.plan(D, idx, starts, tb, spb, pos, planView, 0, 1.3, { lead: 1.8, trail: 1.2, minDist: 0.5, maxDist: 4 });
};

test('plan: settled on the current exchange when nothing is coming soon', () => {
  const D = fixture(), p = planFor(D, 0.05, 4);      // a slow clock: the next speech is ~4 s away
  assert.ok(p.center[1] > 0.3 && p.center[1] < 0.7); // between God (y .9) and Moses (y .1)
});

test('plan: the centre leans toward a far jump before it happens, and the frame widens', () => {
  const D = fixture(), before = planFor(D, 0.5), close = planFor(D, 1.8), after = planFor(D, 4.5);   // before: 1.5 s ahead, outside the must-fit second
  assert.ok(close.center[1] < before.center[1], 'moving down toward Jesus before he speaks');
  assert.ok(close.dist > before.dist, 'easing out ahead of the jump');
  assert.ok(close.jump > 0.3, 'knows a big jump is coming');
  assert.ok(after.dist < close.dist, 'settles back in once the old exchange has faded');
});

test('plan: every weighted exchange near full weight fits on screen', () => {
  const D = fixture(), p = planFor(D, 2.0);
  const pts = [D.voices[4].p, D.voices[1].p];
  assert.ok(p.dist >= DR.fitDistance(pts, p.center, 0, 1.3, planView) - 1e-9);
});

/* ── fast runs (whole Bible, testaments): look a set number of speeches ahead, and let no outlier set the zoom ── */
const crowdFor = (D, opts) => {
  // 40 quick speeches, 0.01 base s apart (100 a second at spb 1): God↔Moses close together, with one far Jesus→Moses
  const near = [0, 1], idx = Int32Array.from(Array.from({ length: 40 }, (_, i) => (i === 25 ? 6 : near[i % 2])));
  const starts = Float64Array.from(Array.from({ length: 41 }, (_, i) => i * 0.01));
  const pos = Float32Array.from(D.voices.flatMap((v) => v.p));
  return DR.plan(D, idx, starts, 0.105, 1, pos, planView, 0, 1.3, { lead: 1.8, trail: 1.2, minDist: 0.5, maxDist: 4, ...opts });
};

test('plan: a crowded run with a speech cap frames the local cluster, not everything in 1.8 s', () => {
  const D = fixture(), wide = crowdFor(D, {}), close = crowdFor(D, { crowd: 8 });
  assert.ok(close.dist < wide.dist, `${close.dist} !< ${wide.dist}`);
});

test('plan: with many speeches in view, an outlier does not set the zoom (quantile)', () => {
  const D = fixture(), all = crowdFor(D, { crowd: 30 }), most = crowdFor(D, { crowd: 30, quantile: 0.85 });
  assert.ok(most.dist < all.dist, `${most.dist} !< ${all.dist}`);
});

test('plan: few speeches in view still fit them all, whatever the quantile', () => {
  const D = fixture();
  assert.equal(planFor(D, 2.0).dist, DR.plan(D, Int32Array.from([0, 1, 6]), Float64Array.from([0, 1, 2, 3]), 2.0, 1,
    Float32Array.from(D.voices.flatMap((v) => v.p)), planView, 0, 1.3, { lead: 1.8, trail: 1.2, minDist: 0.5, maxDist: 4, crowd: 14, quantile: 0.85 }).dist);
});

test('plan: the speech under way always fits, even when the quantile would trim it', () => {
  const D = fixture(), at = crowdFor(D, { crowd: 30, quantile: 0.85 });
  // the same run, at the moment the far Jesus→Moses speech (index 25) is firing
  const idx = Int32Array.from(Array.from({ length: 40 }, (_, i) => (i === 25 ? 6 : [0, 1][i % 2])));
  const starts = Float64Array.from(Array.from({ length: 41 }, (_, i) => i * 0.01)), pos = Float32Array.from(D.voices.flatMap((v) => v.p));
  const firing = DR.plan(D, idx, starts, 0.255, 1, pos, planView, 0, 1.3, { lead: 1.8, trail: 1.2, minDist: 0.5, maxDist: 50, crowd: 30, quantile: 0.85 });
  assert.equal(firing.k, 25);
  const s = D.spans[6], pts = [s[0], ...s[1]].map((v) => D.voices[v].p);
  assert.ok(firing.dist >= DR.fitDistance(pts, firing.center, 0, 1.3, planView) - 1e-5);
  assert.ok(firing.dist > at.dist);
});

test('holdZoom widens at once, holds, then eases back', () => {
  const h = {};
  assert.equal(DR.holdZoom(h, 2, 0.1), 2);
  assert.equal(DR.holdZoom(h, 4, 0.1), 4);           // out: straight away
  assert.equal(DR.holdZoom(h, 2, 1.0), 4);           // still holding
  const r = DR.holdZoom(h, 2, 0.5);                   // past the hold: easing back
  assert.ok(r < 4 && r > 2, String(r));
});

/* ── the home shot and trips ── */
const homeFor = (D, tb, opts = {}) => {
  // God→Moses, Moses→God, Aaron (near) speeches, then one far Jesus→Moses, then back to God→Moses
  const idx = Int32Array.from([0, 1, 0, 1, 0, 6, 0, 1, 0, 1]);
  const starts = Float64Array.from(Array.from({ length: 11 }, (_, i) => i));
  const pos = Float32Array.from(D.voices.flatMap((v, i) => (i === 4 ? [0, -6, 4] : v.p)));   // Jesus far away
  return DR.homeShot(D, idx, starts, tb, 1, pos, planView, 0, 1.3, { minDist: 0.2, maxDist: 50, ...opts });
};

test('homeShot: the far voice is not part of the home shot, and a trip is flagged ahead of time', () => {
  const D = fixture(), before = homeFor(D, 1.5), during = homeFor(D, 5.5), after = homeFor(D, 9.5);
  assert.equal(before.far, null);                     // 3.5 s before the far speech: just home
  assert.ok(homeFor(D, 4.2).far, 'flagged about a second ahead');
  assert.ok(during.far && during.far.j === 5);
  assert.equal(after.far, null);
  // the home distance doesn't jump when the far speech is in the window
  assert.ok(Math.abs(during.homeD - before.homeD) < 0.5 * before.homeD, `${during.homeD} vs ${before.homeD}`);
});

test('lookToward faces the far point and stays within the limit of the slow orbit', () => {
  const th = DR.lookToward([0, 0, 0], [0, 0, -1], 0, 0);   // far point straight ahead along -z: camera at +z (θ = 0)
  assert.ok(Math.abs(th) < 1e-9);
  const lim = DR.lookToward([0, 0, 0], [0, 0, 1], 0, 0, Math.PI / 2);   // behind: wants π, held to π/2
  assert.ok(Math.abs(Math.abs(lim) - Math.PI / 2) < 1e-9);
});
