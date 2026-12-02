// node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixture, load, realData } from './fixture.mjs';

const C = load('play-core.js');
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const all = (D) => ({ okV: new Uint8Array(D.voices.length).fill(1), sph: new Set() });

test('baseDuration', () => {
  near(C.baseDuration(0), 0.35);
  near(C.baseDuration(4), 0.59);
  near(C.baseDuration(11251), 2.2);
});

test('defaultFactor', () => {
  near(C.defaultFactor(536, 'book'), 536 / 75);
  assert.equal(C.defaultFactor(0.59, 'book'), 1);
});

test('baseStarts is cumulative with the total last', () => {
  const D = fixture(), s = C.baseStarts(D, Int32Array.from([0, 1]));
  assert.equal(s.length, 3);
  near(s[1], 0.59);
  near(s[2], 0.59 + 0.71);
});

test('scopeKind', () => {
  assert.equal(C.scopeKind({ t: 'all' }), 'all');
  assert.equal(C.scopeKind({ t: 'nt' }), 'testament');
  assert.equal(C.scopeKind({ t: 'voice', v: 1 }), 'book');
  assert.equal(C.scopeKind({ t: 'story', s: 0 }), 'story');
});

test('scopeSpans: fixture scopes', () => {
  const D = fixture(), ids = (sc) => [...C.scopeSpans(D, sc, null)];
  assert.deepEqual(ids({ t: 'ot' }), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(ids({ t: 'nt' }), [6, 7]);
  assert.deepEqual(ids({ t: 'book', b: 1 }), [2, 3, 4, 5]);
  assert.deepEqual(ids({ t: 'story', s: 0 }), [0, 1]);
  assert.deepEqual(ids({ t: 'voice', v: 4 }), [6, 7]);
  assert.deepEqual(ids({ t: 'pair', v: 1, w: 3 }), [4, 5]);
});

test('scopeSpans: real Genesis', () => {
  const D = realData(), idx = C.scopeSpans(D, { t: 'book', b: 0 }, null);
  assert.equal(idx.length, 611);
  assert.equal(C.castOf(D, idx).length, 105);   // co-speakers included
});

test('scopeSpans: real whole Bible and testaments', () => {
  const D = realData(), n = (t) => C.scopeSpans(D, { t }, null);
  assert.equal(n('all').length, 6347);              // 6,485 less the Compiler's 117 and the 21 one-speech letters
  assert.equal(C.castOf(D, n('all')).length, 1246);   // co-speakers included
  assert.equal(n('nt').length, 1769);
  assert.equal(C.castOf(D, n('nt')).length, 319);   // co-speakers included
  assert.equal(n('ot').length, 4578);
});

test('scopeSpans: filter can empty a scope', () => {
  const D = fixture();
  assert.equal(C.scopeSpans(D, { t: 'all' }, { okV: new Uint8Array(5), sph: new Set() }).length, 0);
});

test('scopeSpans: filter keeps a speech when only a listener matches', () => {
  const D = fixture(), okV = new Uint8Array(5);
  okV[2] = 1; // Aaron only ever listens (speech 4)
  assert.deepEqual([...C.scopeSpans(D, { t: 'all' }, { okV, sph: new Set() })], [4]);
});

test('scopeSpans: sphere filter uses the speech’s own sphere', () => {
  const D = fixture(), f = all(D);
  f.sph = new Set([5]);
  assert.deepEqual([...C.scopeSpans(D, { t: 'all' }, f)], [7]);
});

test('castOf is sorted and includes listeners', () => {
  const D = fixture();
  assert.deepEqual([...C.castOf(D, Int32Array.from([4]))], [0, 1, 2, 3]);
});

test('scopeTitle', () => {
  const D = fixture();
  assert.equal(C.scopeTitle(D, { t: 'all' }), 'Whole Bible');
  assert.equal(C.scopeTitle(D, { t: 'ot' }), 'Old Testament');
  assert.equal(C.scopeTitle(D, { t: 'book', b: 1 }), 'Exodus');
  assert.equal(C.scopeTitle(D, { t: 'story', s: 1 }), 'Let My People Go');
  assert.equal(C.scopeTitle(D, { t: 'pair', v: 1, w: 3 }), 'Moses ⇄ Pharaoh');
});

test('speechSphere: own field', () => {
  const D = fixture();
  assert.equal(C.speechSphere(D, 0), 3);
  assert.equal(C.speechSphere(D, 6), -1);
});

test('speechSphere: fallback', () => {
  const D = fixture();
  assert.equal(C.speechSphere(D, 5), 1); // pair Moses–Pharaoh is mostly economics
  D.spans[3].length = 7;                  // no listener, no field: the speaker's own sphere
  assert.equal(C.speechSphere(D, 3), 1);
});

test('others drops the speaker', () => {
  const D = fixture();
  assert.deepEqual(C.others(D, 2), []);
  assert.deepEqual(C.others(D, 4), [0, 2, 3]);
});

test('caption', () => {
  const D = fixture();
  assert.deepEqual(C.caption(D, 0, 0), { who: '', ref: '', ex: '' });
  assert.deepEqual(C.caption(D, 0, 1), { who: 'God → Moses', ref: '', ex: '' });
  assert.deepEqual(C.caption(D, 4, 2), { who: 'Moses → God, Aaron +1', ref: 'Exodus 6:1-3', ex: '' });
  assert.equal(C.caption(D, 3, 1).who, 'Pharaoh · to no one named');
  assert.equal(C.caption(D, 0, 3).ex, 'Let there be light');
});

test('density', () => {
  const D = fixture(), d = C.density(D, Int32Array.from([0, 1, 2, 3, 4, 5, 6, 7]), 4);
  assert.equal(d.count.reduce((a, b) => a + b, 0), 8);
  assert.deepEqual([...d.count], [2, 2, 2, 2]);
  assert.equal(d.sph[0], 3);
  assert.equal(d.sph[3], 5);
});

test('ticks: books across books, chapters within one', () => {
  const D = fixture();
  assert.deepEqual(C.ticks(D, Int32Array.from([0, 1, 2, 6])), [{ k: 0, label: 'Genesis' }, { k: 2, label: 'Exodus' }, { k: 3, label: 'Matthew' }]);
  assert.deepEqual(C.ticks(D, Int32Array.from([0, 1])), [{ k: 0, label: '1' }, { k: 1, label: '2' }]);
});

test('parsePlayHash: good', () => {
  const D = fixture();
  assert.deepEqual(C.parsePlayHash(D, '#play=book:EXO&s=4&g=1&cap=2&at=5'), { scope: { t: 'book', b: 1 }, s: 4, g: 1, cap: 2, at: 5, set: {} });
  assert.deepEqual(C.parsePlayHash(D, 'play=nt'), { scope: { t: 'nt' }, s: 1, g: 0, cap: 3, at: 0, set: {} });
  assert.deepEqual(C.parsePlayHash(D, 'play=story:S002').scope, { t: 'story', s: 1 });
  assert.deepEqual(C.parsePlayHash(D, 'play=pair:11.13').scope, { t: 'pair', v: 1, w: 3 });
});

test('parsePlayHash: bad input', () => {
  const D = fixture();
  assert.equal(C.parsePlayHash(D, 'play=book:XYZ'), null);
  assert.equal(C.parsePlayHash(D, 'play=story:S999'), null);
  assert.equal(C.parsePlayHash(D, 'play=voice:999'), null);
  assert.equal(C.parsePlayHash(D, 'v=11'), null);
  assert.equal(C.parsePlayHash(D, ''), null);
  assert.equal(C.parsePlayHash(D, 'play=all&s=3').s, 4);
  assert.equal(C.parsePlayHash(D, 'play=all&s=0.1').s, 0.5);
  assert.equal(C.parsePlayHash(D, 'play=all&cap=9').cap, 3);
  assert.equal(C.parsePlayHash(D, 'play=all&at=-4').at, 0);
  assert.equal(C.parsePlayHash(D, 'play=all&s=abc').s, 1);
});

test('playHash round-trips every scope type', () => {
  const D = fixture();
  for (const scope of [{ t: 'all' }, { t: 'ot' }, { t: 'nt' }, { t: 'book', b: 2 }, { t: 'story', s: 0 }, { t: 'voice', v: 4 }, { t: 'pair', v: 1, w: 3 }]) {
    assert.deepEqual(C.parsePlayHash(D, C.playHash(D, scope, {})).scope, scope);
  }
  assert.equal(C.playHash(D, { t: 'book', b: 0 }, { s: 2, g: 1, cap: 1, at: 7 }), 'play=book:GEN&s=2&ga=1&cap=1&at=7');
  assert.equal(C.playHash(D, { t: 'all' }, { s: 1, g: 0, cap: 3, at: 0 }), 'play=all');
});

/* ── Task 3: heat and memory ── */
const ALL8 = Int32Array.from([0, 1, 2, 3, 4, 5, 6, 7]);
const fl = (c, max) => 0.12 + 0.28 * Math.log1p(c) / Math.log1p(max);

test('memory: max counts come from the whole scope', () => {
  const M = C.createMemory(fixture(), ALL8);
  assert.equal(M.maxNode, 6); // Moses
  assert.equal(M.maxEdge, 3); // God–Moses
});

test('memory: fire sets heat 1 and counts', () => {
  const M = C.createMemory(fixture(), ALL8), r = M.fire(0);
  assert.deepEqual(r, { from: 0, co: [], to: [1], edges: [0], ripple: false });
  assert.equal(M.nodeHeat[0], 1);
  assert.equal(M.nodeHeat[1], 1);
  assert.equal(M.edgeHeat[0], 1);
  assert.equal(M.nodeHeat[2], 0);
  assert.equal(M.fired[0] + M.fired[1] + M.fired[2], 2);
});

test('memory: decay toward floor', () => {
  const M = C.createMemory(fixture(), ALL8);
  M.fire(0); M.step(2.5, 2.5, false, 0);
  const f = fl(1, 6);
  near(M.nodeHeat[0], f + (1 - f) * Math.exp(-1), 1e-6);
});

test('memory: floor formula', () => {
  const M = C.createMemory(fixture(), ALL8);
  M.fire(0); M.fire(1); M.step(1e4, 2.5, false, 0);
  near(M.nodeHeat[0], fl(2, 6), 1e-6);   // God: two speeches so far
  near(M.edgeHeat[0], fl(2, 3), 1e-6);   // God–Moses thread
  assert.equal(M.nodeHeat[2], 0);         // never fired: dark
});

test('memory: permanent holds', () => {
  const M = C.createMemory(fixture(), ALL8);
  M.fire(0); M.step(10, C.AFTERGLOW.permanent, false, 0);
  assert.equal(M.nodeHeat[0], 1);
});

test('memory: paused holds and breathes', () => {
  const M = C.createMemory(fixture(), ALL8);
  M.fire(0); M.step(10, 2.5, true, 0);
  near(M.nodeHeat[0], 1, 1e-6);
  M.step(0.016, 2.5, true, 1); // a quarter of a 0.25 Hz cycle: +10%
  near(M.nodeHeat[0], 1.1, 1e-6);
  assert.equal(M.nodeHeat[2], 0);
});

test('memory: scrubTo equals firing then fully decaying', () => {
  const D = fixture(), A = C.createMemory(D, ALL8), B = C.createMemory(D, ALL8);
  A.scrubTo(5);
  for (let k = 0; k < 5; k++) B.fire(k);
  B.step(1e4, 2.5, false, 0); A.step(0.016, 2.5, false, 0);
  assert.deepEqual([...A.nodeHeat].map((x) => x.toFixed(6)), [...B.nodeHeat].map((x) => x.toFixed(6)));
  assert.deepEqual([...A.edgeHeat].map((x) => x.toFixed(6)), [...B.edgeHeat].map((x) => x.toFixed(6)));
  assert.deepEqual([...A.fired], [...B.fired]);
  A.scrubTo(0);
  assert.equal(A.fired.reduce((a, b) => a + b, 0), 0);
});

test('memory: self-address ripples', () => {
  const M = C.createMemory(fixture(), ALL8), r = M.fire(2);
  assert.deepEqual(r, { from: 1, co: [], to: [], edges: [], ripple: true });
  assert.equal(M.edgeHeat.reduce((a, b) => a + b, 0), 0);
  assert.equal(M.nodeHeat[1], 1);
});

/* ── final review fixes ── */
test('caption: a self-addressed speech names the speaker as listener', () => {
  const D = fixture();
  assert.equal(C.caption(D, 2, 1).who, 'Moses · to himself');
  D.voices[1].g = 'F';
  assert.equal(C.caption(D, 2, 1).who, 'Moses · to herself');
  D.voices[1].g = 'U';
  assert.equal(C.caption(D, 2, 1).who, 'Moses · to self');
  assert.equal(C.caption(D, 3, 1).who, 'Pharaoh · to no one named');
});

test('scopeSpans: the book filter limits speeches to the chosen books', () => {
  const D = fixture(), f = all(D);
  f.books = new Set([1]);
  assert.deepEqual([...C.scopeSpans(D, { t: 'all' }, f)], [2, 3, 4, 5]);
  f.books = null;
  assert.equal(C.scopeSpans(D, { t: 'all' }, f).length, 8);
});

test('seekSpan: the same speech, or the next one, in a different list', () => {
  const idx = Int32Array.from([2, 5, 9, 14]);
  assert.equal(C.seekSpan(idx, 5), 1);
  assert.equal(C.seekSpan(idx, 6), 2);
  assert.equal(C.seekSpan(idx, 0), 0);
  assert.equal(C.seekSpan(idx, 99), 3);
  assert.equal(C.seekSpan(new Int32Array(0), 3), 0);
});

/* ── names that hold steady ── */
const seenOf = (rows) => new Map(rows.map(([i, first, last]) => [i, { first, last }]));

test('labelsFrom: a name holds at full strength, fades over the last 0.8 s, then goes', () => {
  const s = seenOf([[7, 0, 10]]);
  assert.deepEqual(C.labelsFrom(s, 12, 4, 10), [{ i: 7, op: 1 }]);
  near(C.labelsFrom(s, 13.6, 4, 10)[0].op, 0.5);
  assert.deepEqual(C.labelsFrom(s, 14.1, 4, 10), []);
});

test('labelsFrom: someone who keeps speaking never pulses (each speech extends the hold)', () => {
  const s = seenOf([[0, 0, 0]]);
  for (let t = 0; t <= 20; t += 0.3) { s.get(0).last = t; assert.equal(C.labelsFrom(s, t + 0.1, 4, 10)[0].op, 1); }
});

test('labelsFrom: order is by first appearance, so names do not reshuffle', () => {
  const s = seenOf([[3, 1, 6], [9, 2, 9], [4, 0, 8]]);
  assert.deepEqual(C.labelsFrom(s, 9.5, 4, 10).map((x) => x.i), [4, 3, 9]);
});

test('labelsFrom: over the cap, the most recent stay (still in first-appearance order)', () => {
  const s = seenOf([[1, 0, 5], [2, 1, 9], [3, 2, 7], [4, 3, 8]]);
  assert.deepEqual(C.labelsFrom(s, 9, 10, 2).map((x) => x.i), [2, 4]);
});

test('labelsFrom: over the cap, people who keep speaking hold their names over one-off voices', () => {
  const s = seenOf([[1, 0, 8], [2, 1, 8.5], [3, 2, 9]]);
  s.get(1).count = 12;                       // God, say: speaking again and again
  assert.deepEqual(C.labelsFrom(s, 9, 10, 2).map((x) => x.i), [1, 3]);
});

test('NAME_HOLD: three timings', () => {
  assert.deepEqual(C.NAME_HOLD, { short: 1.5, medium: 4, long: 10 });
});

/* ── Play is about people speaking to each other: no psalm titles, no one-speech letters ── */
test('playable: editorial titles and whole-book letters are left out; a chorus stays', () => {
  const D = fixture();
  D.books.push({ c: 'Rom', n: 'Romans', t: 1, u: 'ROM' });
  D.voices.push({ id: 20, n: 'The Compiler', r: 'narrator', w: 30, sph: [0, 0, 0, 0, 0, 0, 0], books: [], p: [0, 0, 0] });
  D.spans.push([5, [], 1, '3:0', 12, 0, 'A psalm title']);        // 8: editorial title
  D.spans.push([5, [], 1, '4:0', 12, 0, 'Another title']);        // 9: editorial title
  D.spans.push([5, [], 1, '4:20', 9, 0, 'This ends the prayers']); // 10: the same editor's note
  D.spans.push([1, [], 3, '1:1-16', 900, 0, 'A whole letter']);    // 11: the only speech in Romans
  D.spans.push([3, [], 1, '9:1', 20, 0, 'A chorus line']);         // 12: narrator-marked, but part of the scene
  D.spanStory = null;
  const all = [...C.scopeSpans(D, { t: 'all' }, null)];
  assert.ok(!all.includes(8) && !all.includes(9) && !all.includes(10), 'editorial voice left out');
  assert.ok(!all.includes(11), 'one-speech letter left out');
  assert.ok(all.includes(12), 'chorus kept');
  assert.equal(C.scopeSpans(D, { t: 'book', b: 3 }, null).length, 0);
});

test('playable: the real Bible', () => {
  const D = realData(), n = (sc) => C.scopeSpans(D, sc, null).length, book = (x) => D.books.findIndex((b) => b.n === x);
  assert.equal(n({ t: 'book', b: book('Psalms') }), 150);          // 267 minus 117 Compiler speeches
  assert.equal(n({ t: 'book', b: book('Song of Songs') }), 41);    // the Choir stays
  assert.equal(n({ t: 'book', b: book('Romans') }), 0);
  assert.equal(n({ t: 'book', b: book('Hebrews') }), 0);
  assert.equal(n({ t: 'book', b: book('Proverbs') }), 17);
  assert.equal(n({ t: 'book', b: book('Ecclesiastes') }), 20);
});

test('playHash: a shared link carries every setting, and bad values are ignored', () => {
  const D = fixture(), set = { style: 'neural', colour: 'heat', music: 'off', names: 'long', labels: 'cast', glow: 'short' };
  const h = C.playHash(D, { t: 'book', b: 1 }, { s: 2, g: 1, cap: 2, set });
  assert.deepEqual(C.parsePlayHash(D, h).set, set);
  assert.deepEqual(C.parsePlayHash(D, 'play=all&st=bogus&col=heat').set, { colour: 'heat' });
});

test('parsePlayHash: gather uses ga, so the gender filter (g=F) in the same link is not mistaken for it', () => {
  const D = fixture();
  assert.equal(C.parsePlayHash(D, 'play=all&g=F').g, 0);
  assert.equal(C.parsePlayHash(D, 'play=all&ga=1&g=F').g, 1);
});

test('plan and set scopes (real data)', () => {
  const D = realData(), P = D.plans.findIndex(p => p.id === 'adventJourneyChronological');
  assert.ok(P >= 0, 'Advent Journey is in the data');
  const plan = { t: 'plan', p: P }, idx = [...C.scopeSpans(D, plan, null)];
  assert.ok(idx.length > 0);
  /* chronological: stories come in the plan's order, each story's speeches in Bible order */
  const rank = new Map(D.plans[P].s.map((s, k) => [s, k]));
  for (let k = 1; k < idx.length; k++) {
    const a = rank.get(D.spanStory[idx[k - 1]]), b = rank.get(D.spanStory[idx[k]]);
    assert.ok(a < b || (a === b && idx[k - 1] < idx[k]));
  }
  assert.equal(C.orderLabel(D, plan), 'in reading-plan order');
  assert.equal(C.scopeTitle(D, plan), 'Advent Journey');
  const year = { t: 'plan', p: D.plans.findIndex(p => p.id === 'Bible1Year') };
  assert.equal(C.scopeKind(year, D), 'testament');
  assert.equal(C.orderLabel(D, year), 'in Bible order');
  /* a selection is the union of its books and stories, in Bible order */
  const gen = D.books.findIndex(b => b.u === 'GEN'), exo = D.books.findIndex(b => b.u === 'EXO');
  const set = C.normSet([exo, gen], [D.stories.findIndex(s => s.id === 'S300')]);
  const both = [...C.scopeSpans(D, set, null)];
  assert.equal(both.length, C.scopeSpans(D, { t: 'book', b: gen }, null).length + C.scopeSpans(D, { t: 'book', b: exo }, null).length + C.scopeSpans(D, { t: 'story', s: set.s[0] }, null).length);
  assert.deepEqual(both, [...both].sort((a, b) => a - b));
  assert.equal(C.scopeKind(set, D), 'book');
  assert.equal(C.scopeKind(C.normSet([], [0, 1]), D), 'story');
});

test('plan and set links round-trip', () => {
  const D = realData(), P = D.plans.findIndex(p => p.id === 'christmas7');
  const plan = C.parsePlayHash(D, '#' + C.playHash(D, { t: 'plan', p: P }, {}));
  assert.deepEqual(plan.scope, { t: 'plan', p: P });
  const set = C.normSet([1, 0], [5]), h = C.playHash(D, set, {});
  assert.equal(h, 'play=set:GEN,EXO,' + D.stories[5].id);
  assert.deepEqual(C.parsePlayHash(D, '#' + h).scope, set);
  assert.equal(C.parsePlayHash(D, '#play=set:NOPE'), null);
  assert.equal(C.parsePlayHash(D, '#play=plan:nope'), null);
});

test('sphere filter: a speech counts for every sphere its words are tagged with (real data)', () => {
  const D = realData(), f = (j) => ({ okV: new Uint8Array(D.voices.length).fill(1), sph: new Set([j]) });
  const n = (j) => C.scopeSpans(D, { t: 'all' }, f(j)).length, total = C.scopeSpans(D, { t: 'all' }, null).length;
  /* every sphere has a real share of the conversations, Communication and Celebration included */
  for (let j = 0; j < 7; j++) {
    const tagged = C.scopeSpans(D, { t: 'all' }, null).filter(si => (D.spans[si][7] || [])[j] > 0).length;
    assert.equal(n(j), tagged, D.spheres[j]);
    assert.ok(n(j) > total * 0.1, `${D.spheres[j]}: ${n(j)} of ${total}`);
  }
});

const SL = load('spheres.js');
test('main sphere: a tie is settled by context, then by the rarer sphere, never by list order', () => {
  const D = realData();
  // family and celebration tied, no context: celebration is rarer across the Bible
  assert.equal(SL.main(D, [5, 0, 0, 0, 0, 0, 5]), 6);
  // the same tie, but the conversation leans family: family
  assert.equal(SL.main(D, [5, 0, 0, 0, 0, 0, 5], [[9, 0, 0, 0, 0, 0, 2]]), 0);
  assert.equal(SL.main(D, [0, 0, 0, 0, 0, 0, 0]), -1);
  // across all speeches, Communication and Celebration now win their fair share of ties
  const won = new Array(7).fill(0);
  D.spans.forEach((s, si) => { const j = C.speechSphere(D, si); if (j >= 0) won[j]++; });
  assert.ok(won[5] > 100 && won[6] > 100, JSON.stringify(won));   // was 40 and 46 when ties went by list order
});

test('untagged speeches: grey (-1) and in no sphere filter', () => {
  const D = realData(), si = D.spans.findIndex((s) => !s[7].some((x) => x > 0));
  assert.ok(si >= 0);
  assert.equal(C.speechSphere(D, si), -1);
  for (let j = 0; j < 7; j++) assert.equal(C.leansTo(D, si, new Set([j])), false);
});

test('co-speakers: both speak, both are in the cast and the caption', () => {
  const D = realData(), si = D.spans.findIndex((s) => s.length > 8);
  const sp = C.speakers(D, si);
  assert.ok(sp.length > 1);
  for (const v of sp) assert.ok([...C.castOf(D, Int32Array.from([si]))].includes(v));
  assert.ok(C.caption(D, si, 1).who.includes(' & '));
  assert.ok(C.scopeSpans(D, { t: 'voice', v: sp[1] }, null).includes(si));
});
