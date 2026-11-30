// node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './fixture.mjs';

const DR = load('play-director.js');
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const dir = () => DR.createDirector({ fov: 42, minR: 0.45, maxR: 2.75, margin: 1.35, hold: 1.2, inner: 0.7, change: 0.35 });
const pts = (...ps) => ps.map(([p, w = 1]) => ({ p, w }));

test('director: first call frames', () => {
  const f = dir().update(pts([[0.2, 0, 0]], [[0.4, 0, 0]]), 0);
  assert.equal(f.changed, true);
  near(f.t[0], 0.3);
});

test('director: two close points push in', () => {
  assert.equal(dir().update(pts([[0, 0, 0]], [[0.02, 0, 0]]), 0).r, 0.45);
});

test('director: far points pull out', () => {
  assert.equal(dir().update(pts([[-1, 0, 0]], [[1, 0, 0]]), 0).r, 2.75);
});

test('director: spread is weighted', () => {
  const without = dir().update(pts([[-0.4, 0, 0]], [[0.4, 0, 0]]), 0);
  const withCentre = dir().update(pts([[-0.4, 0, 0], 1], [[0.4, 0, 0], 1], [[0, 0, 0], 0.25]), 0);
  near(withCentre.t[0], 0);
  near(without.r, 0.4 * 1.35 / Math.tan(21 * Math.PI / 180));
  assert.ok(withCentre.r < without.r);
});

test('director: holds inside hysteresis', () => {
  const d = dir();
  d.update(pts([[0, 0, 0]], [[0.02, 0, 0]]), 0);
  assert.equal(d.update(pts([[-1, 0, 0]], [[1, 0, 0]]), 0.5).changed, false); // too soon
  const same = d.update(pts([[0.01, 0, 0]], [[0.03, 0, 0]]), 3);              // inside the inner 70%, same size
  assert.equal(same.changed, false);
  near(same.t[0], 0.01);
});

test('director: reframes after hold when a point leaves', () => {
  const d = dir();
  d.update(pts([[0, 0, 0]], [[0.02, 0, 0]]), 0);
  const f = d.update(pts([[0.5, 0, 0]], [[0.52, 0, 0]]), 2);
  assert.equal(f.changed, true);
  near(f.t[0], 0.51);
});

test('director: reframes when the needed size changes by more than 35%', () => {
  const d = dir();
  d.update(pts([[-0.3, 0, 0]], [[0.3, 0, 0]]), 0);
  assert.equal(d.update(pts([[-1, 0, 0]], [[1, 0, 0]]), 2).changed, true);
});

test('director: reset frames again at once', () => {
  const d = dir();
  d.update(pts([[0, 0, 0]], [[0.02, 0, 0]]), 0);
  d.reset();
  assert.equal(d.update(pts([[-1, 0, 0]], [[1, 0, 0]]), 0.1).changed, true);
});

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
