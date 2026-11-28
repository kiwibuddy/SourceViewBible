// Precompute a deterministic 3D force layout for the voice constellation.
// Reads data/network.json (from prep_data.py) and writes node positions back as "p": [x,y,z],
// normalised to a unit sphere. Run: node tools/layout_network.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const file = join(here, '..', 'data', 'network.json');
const net = JSON.parse(readFileSync(file, 'utf8'));
const N = net.nodes.length;
const rnd = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// seed on a golden-spiral sphere, ordered by first appearance so the story arc is the starting shape
const order = net.nodes.map((n, i) => i).sort((a, b) => (net.nodes[a].f - net.nodes[b].f) || (a - b));
const P = new Float64Array(N * 3);
order.forEach((idx, k) => {
  const y = 1 - (k / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = k * 2.399963229728653;
  const R = 300 * (0.85 + 0.3 * rnd(idx));
  P[idx * 3] = Math.cos(th) * r * R; P[idx * 3 + 1] = y * R; P[idx * 3 + 2] = Math.sin(th) * r * R;
});
const deg = new Float64Array(N);
net.edges.forEach(([a, b, c]) => { deg[a] += c; deg[b] += c; });

const V = new Float64Array(N * 3);
const ITER = 420;
for (let it = 0; it < ITER; it++) {
  const cool = 1 - it / ITER;
  const F = new Float64Array(N * 3);
  // repulsion (all pairs)
  for (let i = 0; i < N; i++) {
    const xi = P[i * 3], yi = P[i * 3 + 1], zi = P[i * 3 + 2];
    for (let j = i + 1; j < N; j++) {
      let dx = xi - P[j * 3], dy = yi - P[j * 3 + 1], dz = zi - P[j * 3 + 2];
      let d2 = dx * dx + dy * dy + dz * dz + 25;
      const f = 2600 / d2;
      const inv = 1 / Math.sqrt(d2);
      dx *= f * inv; dy *= f * inv; dz *= f * inv;
      F[i * 3] += dx; F[i * 3 + 1] += dy; F[i * 3 + 2] += dz;
      F[j * 3] -= dx; F[j * 3 + 1] -= dy; F[j * 3 + 2] -= dz;
    }
  }
  // springs along conversations
  for (const [a, b, c] of net.edges) {
    const dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], dz = P[b * 3 + 2] - P[a * 3 + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
    const rest = 34, k = 0.035 * (1 + Math.log1p(c)) * 0.5;
    const f = k * (d - rest);
    const ux = dx / d, uy = dy / d, uz = dz / d;
    F[a * 3] += ux * f; F[a * 3 + 1] += uy * f; F[a * 3 + 2] += uz * f;
    F[b * 3] -= ux * f; F[b * 3 + 1] -= uy * f; F[b * 3 + 2] -= uz * f;
  }
  // gentle gravity, stronger for isolated voices so they stay on a soft outer shell
  for (let i = 0; i < N; i++) {
    const g = deg[i] > 0 ? 0.012 : 0.004;
    F[i * 3] -= P[i * 3] * g; F[i * 3 + 1] -= P[i * 3 + 1] * g; F[i * 3 + 2] -= P[i * 3 + 2] * g;
  }
  const step = 0.9 * cool + 0.05;
  for (let i = 0; i < N * 3; i++) {
    V[i] = (V[i] + F[i]) * 0.55;
    const v = Math.max(-12, Math.min(12, V[i] * step));
    P[i] += v;
  }
}
// centre and normalise to the 98th-percentile radius
let cx = 0, cy = 0, cz = 0;
for (let i = 0; i < N; i++) { cx += P[i * 3]; cy += P[i * 3 + 1]; cz += P[i * 3 + 2]; }
cx /= N; cy /= N; cz /= N;
const radii = [];
for (let i = 0; i < N; i++) { P[i * 3] -= cx; P[i * 3 + 1] -= cy; P[i * 3 + 2] -= cz; radii.push(Math.hypot(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); }
const R98 = radii.slice().sort((a, b) => a - b)[Math.floor(N * 0.98)] || 1;
net.nodes.forEach((n, i) => { n.p = [P[i * 3] / R98, P[i * 3 + 1] / R98, P[i * 3 + 2] / R98].map((v) => Math.round(v * 1000) / 1000); });
writeFileSync(file, JSON.stringify(net));
console.log('laid out', N, 'nodes,', net.edges.length, 'edges; r98 =', R98.toFixed(1));
