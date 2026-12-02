// node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, realData } from './fixture.mjs';

const M = load('play-music.js');
const D = realData();
const book = (n) => D.books.findIndex((b) => b.n === n);

test('genreOf: books by their kind of writing', () => {
  assert.equal(M.genreOf(D, { t: 'book', b: book('Genesis') }), 'law');
  assert.equal(M.genreOf(D, { t: 'book', b: book('Judges') }), 'history');
  assert.equal(M.genreOf(D, { t: 'book', b: book('Psalms') }), 'wisdom');
  assert.equal(M.genreOf(D, { t: 'book', b: book('Jeremiah') }), 'prophets');
  assert.equal(M.genreOf(D, { t: 'book', b: book('Jonah') }), 'prophets');
  assert.equal(M.genreOf(D, { t: 'book', b: book('Mark') }), 'gospels');
  assert.equal(M.genreOf(D, { t: 'book', b: book('Acts') }), 'acts');
  assert.equal(M.genreOf(D, { t: 'book', b: book('Romans') }), 'letters');
  assert.equal(M.genreOf(D, { t: 'book', b: book('Revelation') }), 'apocalyptic');
});

test('genreOf: the whole Bible and the testaments are epic; a story takes its book', () => {
  assert.equal(M.genreOf(D, { t: 'all' }), 'epic');
  assert.equal(M.genreOf(D, { t: 'nt' }), 'epic');
  const s = D.stories.findIndex((x) => x.b === book('Exodus'));
  assert.equal(M.genreOf(D, { t: 'story', s }), 'law');
});

test('genreOf: a voice or pair takes the book where their first speech in the run is', () => {
  assert.equal(M.genreOf(D, { t: 'voice', v: 0 }, Int32Array.from([D.spans.findIndex((s) => s[2] === book('Mark'))])), 'gospels');
});

const T = [
  { id: 'a', title: 'A', file: 'music/a.mp3', genres: ['epic', 'history'] },
  { id: 'b', title: 'B', file: 'music/b.mp3', genres: ['wisdom'] },
  { id: 'c', title: 'C', file: 'music/c.mp3', genres: ['epic'] },
];

test('pickTracks: tracks for the genre, else the epic ones, else everything', () => {
  assert.deepEqual(M.pickTracks(T, 'wisdom').map((t) => t.id), ['b']);
  assert.deepEqual(M.pickTracks(T, 'gospels').map((t) => t.id), ['a', 'c']);
  assert.deepEqual(M.pickTracks([T[1]], 'gospels').map((t) => t.id), ['b']);
  assert.deepEqual(M.pickTracks([], 'epic'), []);
});

test('playlist: auto rotates its start between runs; a chosen track plays alone; off is silent', () => {
  const first = M.playlist(T, 'auto', 'epic', 0).map((t) => t.id), second = M.playlist(T, 'auto', 'epic', 1).map((t) => t.id);
  assert.deepEqual(first, ['a', 'c']);
  assert.deepEqual(second, ['c', 'a']);
  assert.deepEqual(M.playlist(T, 'b', 'epic', 0).map((t) => t.id), ['b']);
  assert.deepEqual(M.playlist(T, 'off', 'epic', 0), []);
  assert.deepEqual(M.playlist(T, 'missing', 'epic', 0).map((t) => t.id), ['a', 'c']); // an unknown choice falls back to auto
});

test('the library: every kind of writing has at least two tracks to rotate', () => {
  for (const g of ['epic', 'law', 'history', 'wisdom', 'prophets', 'gospels', 'acts', 'letters', 'apocalyptic']) {
    assert.ok(M.TRACKS.filter((t) => t.genres.includes(g)).length >= 2, g);
  }
  assert.equal(M.TRACKS.length, 10);
});

test('the library: every track names its file and a credit; licensed ones say so', () => {
  for (const t of M.TRACKS) {
    assert.match(t.file, /^music\/.+\.mp3$/);
    assert.ok(t.credit && t.credit.length > 5, t.id);
  }
  for (const t of M.TRACKS.filter((t) => t.file.startsWith('music/library/'))) assert.match(t.credit, /Kevin MacLeod.*CC BY 4\.0/);
});
