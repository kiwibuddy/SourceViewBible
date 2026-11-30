// Deterministic 3D force layout for the Relationships constellation.
// Reads data/rel.json, writes voices[i].p = [x,y,z] (unit sphere). Run after build_data.py:
//   node tools/layout.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'rel.json');
const D = JSON.parse(readFileSync(file, 'utf8'));
const V = D.voices, N = V.length;
const rnd = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const deg = new Float64Array(N);
D.pairs.forEach((p) => { const w = p.ab + p.ba; deg[p.a] += w; deg[p.b] += w; });

// seed: golden spiral ordered by first speech (the story arc), listeners after their first partner
const firstOf = V.map((v, i) => (v.first ?? 1e9) + rnd(i));
const order = V.map((_, i) => i).sort((a, b) => firstOf[a] - firstOf[b]);
const P = new Float64Array(N * 3), Vel = new Float64Array(N * 3);
order.forEach((idx, k) => {
  const y = 1 - (k / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = k * 2.399963229728653, R = 320 * (0.85 + 0.3 * rnd(idx));
  P[idx * 3] = Math.cos(th) * r * R; P[idx * 3 + 1] = y * R; P[idx * 3 + 2] = Math.sin(th) * r * R;
});
const ITER = 460;
for (let it = 0; it < ITER; it++) {
  const cool = 1 - it / ITER, F = new Float64Array(N * 3);
  for (let i = 0; i < N; i++) {
    const xi = P[i * 3], yi = P[i * 3 + 1], zi = P[i * 3 + 2];
    for (let j = i + 1; j < N; j++) {
      let dx = xi - P[j * 3], dy = yi - P[j * 3 + 1], dz = zi - P[j * 3 + 2];
      const d2 = dx * dx + dy * dy + dz * dz + 25, f = 2200 / d2, inv = 1 / Math.sqrt(d2);
      dx *= f * inv; dy *= f * inv; dz *= f * inv;
      F[i * 3] += dx; F[i * 3 + 1] += dy; F[i * 3 + 2] += dz; F[j * 3] -= dx; F[j * 3 + 1] -= dy; F[j * 3 + 2] -= dz;
    }
  }
  for (const p of D.pairs) {
    const a = p.a, b = p.b, c = p.ab + p.ba;
    const dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], dz = P[b * 3 + 2] - P[a * 3 + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6, f = 0.018 * (1 + Math.log1p(c)) * (d - 30);
    F[a * 3] += dx / d * f; F[a * 3 + 1] += dy / d * f; F[a * 3 + 2] += dz / d * f;
    F[b * 3] -= dx / d * f; F[b * 3 + 1] -= dy / d * f; F[b * 3 + 2] -= dz / d * f;
  }
  for (let i = 0; i < N; i++) {
    const g = deg[i] > 0 ? 0.012 : 0.0045;
    F[i * 3] -= P[i * 3] * g; F[i * 3 + 1] -= P[i * 3 + 1] * g; F[i * 3 + 2] -= P[i * 3 + 2] * g;
  }
  const step = 0.9 * cool + 0.05;
  for (let i = 0; i < N * 3; i++) { Vel[i] = (Vel[i] + F[i]) * 0.55; P[i] += Math.max(-12, Math.min(12, Vel[i] * step)); }
}
let c = [0, 0, 0]; for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) c[k] += P[i * 3 + k] / N;
const radii = []; for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] -= c[k]; radii.push(Math.hypot(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); }
const R98 = radii.slice().sort((a, b) => a - b)[Math.floor(N * 0.98)] || 1;
V.forEach((v, i) => { v.p = [0, 1, 2].map((k) => Math.round(P[i * 3 + k] / R98 * 1000) / 1000); });
writeFileSync(file, JSON.stringify(D));
console.log('laid out', N, 'voices,', D.pairs.length, 'relationships');
