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
