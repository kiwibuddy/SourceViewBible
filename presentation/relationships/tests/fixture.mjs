// A small hand-made REL_DATA for Play mode tests, plus loaders for the page's scripts and the real data.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
export const require = createRequire(import.meta.url);
export const load = (name) => require(join(HERE, '..', 'src', name));
let real = null;
export const realData = () => real || (real = JSON.parse(readFileSync(join(HERE, '..', 'data', 'rel.json'), 'utf8')));

const z = () => [0, 0, 0, 0, 0, 0, 0];
const sph = (k, n) => { const a = z(); a[k] = n; return a; };
const voice = (id, n, r, w, s, p, g = 'U') => ({ id, n, r, w, g, sph: s, books: [], p });

export const fixture = () => ({
  books: [
    { c: 'Gen', n: 'Genesis', t: 0, u: 'GEN' },
    { c: 'Exo', n: 'Exodus', t: 0, u: 'EXO' },
    { c: 'Mat', n: 'Matthew', t: 1, u: 'MAT' },
  ],
  spheres: ['family', 'economics', 'government', 'religion', 'education', 'communication', 'celebration'],
  voices: [
    voice(10, 'God', 'god', 900, sph(3, 9), [0, 0.9, 0]),
    voice(11, 'Moses', 'lead', 500, sph(2, 5), [0.4, 0.1, 0], 'M'),
    voice(12, 'Aaron', 'support', 80, z(), [0.5, -0.2, 0.1]),
    voice(13, 'Pharaoh', 'support', 60, sph(1, 4), [-0.5, -0.3, 0]),
    voice(14, 'Jesus', 'lead', 700, sph(0, 1), [0, -0.6, 0.4]),
  ],
  pairs: [
    { a: 0, b: 1, ab: 1, ba: 1, wab: 4, wba: 9, sph: sph(3, 3), spans: [0, 1] },
    { a: 1, b: 3, ab: 2, ba: 0, wab: 186, wba: 0, sph: sph(1, 4), spans: [4, 5] },
    { a: 1, b: 2, ab: 1, ba: 0, wab: 36, wba: 0, sph: sph(2, 3), spans: [4] },
    { a: 1, b: 4, ab: 0, ba: 1, wab: 0, wba: 0, sph: z(), spans: [6] },
    { a: 0, b: 4, ab: 1, ba: 0, wab: 11251, wba: 0, sph: sph(5, 9), spans: [7] },
  ],
  spans: [
    [0, [1], 0, '1:3', 4, 1, 'Let there be light', sph(3, 4)],          // 0 God → Moses
    [1, [0], 0, '2:1', 9, 2, 'Here I am', sph(0, 1)],                    // 1 Moses → God
    [1, [1], 1, '3:1', 16, 2, 'I will go over', sph(6, 1)],              // 2 self-addressed
    [3, [], 1, '5:2', 25, 3, 'Who is the Lord', sph(1, 2)],              // 3 no listener
    [1, [0, 2, 3], 1, '6:1-3', 36, 2, 'Three listeners', sph(2, 3)],     // 4 three listeners
    [1, [3], 1, '7:1', 150, 2, 'Let my people go'],                      // 5 no 8th field
    [4, [1], 2, '1:1', 0, 2, '', z()],                                   // 6 no sphere words
    [0, [4], 2, '2:5', 11251, 1, 'This is my Son …', sph(5, 9)],         // 7 longest
  ],
  stories: [
    { id: 'S001', t: 'Beginnings', b: 0, c1: 1, v1: 1, b2: 0, c2: 3, v2: 24, n: 2 },
    { id: 'S002', t: 'Let My People Go', b: 1, c1: 1, v1: 1, b2: 1, c2: 9, v2: 35, n: 4 },
    { id: 'S003', t: 'Empty', b: 1, c1: 10, v1: 1, b2: 1, c2: 12, v2: 1, n: 0 },
  ],
  spanStory: [0, 0, 1, 1, 1, 1, -1, -1],
});
