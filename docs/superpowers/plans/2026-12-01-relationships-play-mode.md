# Relationships Play Mode ("Lightning") Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a full-screen, cinematic Play mode to SourceView Relationships. Every speech in a chosen scope fires as lightning from speaker to listeners in Bible order, and heat and memory build up into a visible web.

**Architecture:** The pure logic goes in two new classic-script files, both testable with `node --test`:
- `play-core.js`: scopes, schedule, heat and memory, captions, links, density.
- `play-director.js`: camera framing and the gather layout.

Rendering goes in `play-fx.js`: bolts, rings, ripples and bloom, all drawing into the existing three.js scene through a few new hooks in `scene.js`. Cinema mode, the transport, the cog and the scope picker go in `play-ui.js`. It talks to `ui.js` through a small `window.REL_UI` bridge. `build.py` inlines all of them into the single `index.html`. The story data comes from SVB-Reader's `SegmentTitles.json` and is folded into `rel.json` by a new `tools/stories.py`, which `tools/build_data.py` calls.

**Tech Stack:** three.js r149 classic build (already vendored), vanilla ES2020, Python 3 stdlib (`unittest`), Node 22 (`node --test`, tests only).

**Spec:** `docs/superpowers/specs/2026-11-30-relationships-play-mode-design.md`. Read it first; this plan argues from it.

All paths below are relative to `presentation/relationships/` unless they start with `docs/`.

## Global Constraints

- One self-contained `index.html` built by `build.py`. It works offline, with no new libraries and no CDN scripts.
- three.js r149 classic. No `examples/js` and no `UnrealBloomPass`; bloom is our own.
- No change to how exploration mode looks or behaves. Filters, panels, word search, verse pop-up, `#v= #p= #w= #f=` links, `F`, `L`, `E`, `/` and `Esc` all work as before when Play isn't active.
- A bolt is drawn only for a real speech, from its speaker (`spans[si][0]`) to its listeners (`spans[si][1]` minus the speaker). If no other listener is left, draw a ripple, never a made-up bolt.
- Order is canonical: the order of `D.spans`. Copy says "in Bible order", never "in time" or "chronological".
- No fast cuts, no camera whip, no strobing. Bolt flicker happens only inside the 80–220 ms strike window, and bloom is capped (Task 8).
- Captions with excerpts carry "NLT © Tyndale House Foundation".
- Data rebuilds run locally: `python3 tools/build_data.py && node tools/layout.mjs && python3 build.py`. `layout.mjs` must always follow `build_data.py`.
- Performance target: 60 fps on a recent laptop at whole-Bible 8×. Bolt pool 160 × 12 segments, with no allocation per speech.
- Tests: `node --test tests/` and `python3 -m unittest discover -s tests -p 'test_*.py'` (both run from `presentation/relationships/`).

## Review Focus

1. **Self-addressed and listener-less speeches.** 333 speeches list their speaker among the listeners, and 867 have no other listener. Each must ripple from the speaker, never bolt to itself. The test goes in Task 3 (`memory: self-address ripples`) and Task 7 (`fx: ripple path`).
2. **Filters that leave a scope empty** (e.g. "Women" + a story with no women). The picker greys the scope and says "No conversations match your filters"; cinema never opens with zero speeches. Tested in Task 2 (`scopeSpans: filter can empty a scope`) and Task 10 (browser check).
3. **An older `rel.json`** with no 8th span field and no `stories`. Sphere colour falls back, the Story tab is hidden, and nothing throws. Tested in Task 2 (`speechSphere: fallback`) and Task 10.
4. **Malformed or out-of-range links**: `#play=book:XYZ`, `story:S999`, `at=99999`, `s=3`. Unknown scopes are ignored and numbers are clamped or snapped. Tested in Task 2 (`parsePlayHash: bad input`).
5. **Leaving full screen from the browser** (Esc consumed by the browser, a hidden tab, a refused full-screen request). Play pauses and cinema stays usable; returning to the tab never bursts hundreds of bolts. Tested in Task 9 (browser check with `document.exitFullscreen()` and `visibilitychange`).

---

## File map

| File | Responsibility |
|---|---|
| `tools/stories.py` (new) | Parse `SegmentTitles.json` and assign each speech to a story |
| `tools/build_data.py` (modify) | Call `stories.py`; write `stories` and `spanStory` into `rel.json` |
| `src/play-core.js` (new) | Pure: scopes, cast, durations, schedule, memory/heat, captions, density, links |
| `src/play-director.js` (new) | Pure: camera framing with hysteresis; gather force layout |
| `src/scene.js` (modify) | Hooks: heat attribute, colour modes, camera target, frame and render hooks, live positions, manual-camera callback |
| `src/play-fx.js` (new) | Bolt ribbons, forks, shock rings, ripples, bloom |
| `src/play-ui.js` (new) | Cinema mode, engine loop, transport, density bar, scope picker, cog, captions, labels, keys, links, end card |
| `src/ui.js` (modify) | `window.REL_UI` bridge, Play hits in search, panel Play links, key hand-off |
| `src/shell.html`, `src/app.css` (modify) | Play button, cinema layer markup and styles |
| `build.py` (modify) | Inline the four new scripts after `ui.js`, in order core → director → fx → ui |
| `tests/` (new) | `test_stories.py`, `play-core.test.mjs`, `play-director.test.mjs`, `fixture.mjs` |
| `README.md` (modify) | Play mode section and the test commands |

Each `src/play-*.js` pure module ends with:
`if (typeof module === 'object' && module.exports) module.exports = API; else window.PLAY_CORE = API;` (respectively `PLAY_DIRECTOR`), so Node tests can `require` it and the page gets a global.

---

### Task 1: Stories in the data

**Files:**
- Create: `tools/stories.py`, `tests/test_stories.py`
- Modify: `tools/build_data.py` (argparse, plus the `data = {…}` dict at the end)

**Interfaces:**
- Produces in `rel.json`:
  - `stories: [{id:"S001", t:"God Creates", b:<book index>, c1, v1, b2:<book index>, c2, v2}]`, in canonical order. `b2 == b` except for S096 and S115.
  - `spanStory: [int]`, the same length as `spans`, holding an index into `stories` or −1.
  - `stories[k].n`: the number of speeches assigned to story `k`.
- `stories.py`:
  - `parse_ref(ref: str) -> (c1, v1, h1, c2, v2, h2)`. `h` is `''`, `'a'` or `'b'`. `"41:1-57"` means chapter 41, verses 1–57.
  - `load_stories(path, books) -> list[dict]`
  - `assign(spans, stories) -> (span_story: list[int], unassigned: int)`

- [ ] **Step 1: Write the failing tests** in `tests/test_stories.py` (`unittest`):
  - `test_parse_simple`: `parse_ref("1:1-2:25") == (1,1,'',2,25,'')`
  - `test_parse_same_chapter`: `parse_ref("41:1-57") == (41,1,'',41,57,'')`
  - `test_parse_half_verse`: `parse_ref("4:1b-8:22") == (4,1,'b',8,22,'')`, and `parse_ref("16:15-19:8a")[5] == 'a'`
  - `test_split_verse_goes_to_earlier_story`: two stories `2Sa 16:15-19:8a` and `19:8b-21:14`. A speech at `19:8` gets the first; one at `19:9` gets the second.
  - `test_cross_book`: story S096 (`1Sa`→`2Sa`, `31:1-2:7`) gets speeches at 1Sa 31:4 and 2Sa 1:5, and not 2Sa 2:8.
  - `test_real_file` (skipped if the file is missing): it loads `~/Documents/GitHub/SVB-Reader/assets/data/SegmentTitles.json`. Assert 365 stories, only `S` ids (the 66 `I` intros dropped), and `unassigned <= 95` against the real `data/rel.json` spans.
- [ ] **Step 2: Run them to verify they fail.** Run `python3 -m unittest tests/test_stories.py -v`. Expected: `ModuleNotFoundError: stories`.
- [ ] **Step 3: Implement `tools/stories.py`.**
  - A speech's position is its book and its **first** verse (`"c:v"` or `"c:v-v"` → `(c, v)`).
  - Bounds compare as tuples `(book, c, v)`. An upper bound ending in `a` is inclusive at that verse. A lower bound starting with `b` is **exclusive** at that verse (the split verse goes to the earlier story).
  - Map book codes through `books[i]["c"]`. Codes are identical (`Gen`, `1Sa`, …).
- [ ] **Step 4: Run the tests to verify they pass.** Expected: all OK.
- [ ] **Step 5: Wire it into `build_data.py`.**
  - Add `--stories PATH`, defaulting to `~/Documents/GitHub/SVB-Reader/assets/data/SegmentTitles.json`.
  - If the file is missing, print a warning and write `stories: []` and `spanStory: []`. Don't fail.
  - Print `stories: 365, with speeches: N, unassigned speeches: U`.
- [ ] **Step 6: Rebuild and check.** Run `python3 tools/build_data.py && node tools/layout.mjs && python3 build.py`. Expected: unassigned is about 0–20 (the first test placed 6,390 before the half-verse and cross-book fixes), and stories with speeches is about 337 (365 − ~28 empty). Check that voice positions are unchanged: `python3 -c` comparing `voices[*].p` against `git show HEAD:presentation/relationships/data/rel.json` prints `True`.
- [ ] **Step 7: Commit.**
  ```bash
  git add tools/stories.py tools/build_data.py tests/test_stories.py data/rel.json index.html
  git commit -m "Relationships: stories in rel.json for Play mode"
  ```

### Task 2: play-core: scopes, timing, captions and links

**Files:**
- Create: `src/play-core.js`, `tests/fixture.mjs`, `tests/play-core.test.mjs`

**Interfaces:**
- Produces `PLAY_CORE`:
  - A scope is `{t:'all'|'ot'|'nt'|'book'|'story'|'voice'|'pair', b?:int, s?:int, v?:int, w?:int}`. `b` is a book index, `s` a story index, `v` a voice index, and `pair` uses `v` and `w`.
  - `scopeSpans(D, scope, filter|null) -> Int32Array`: span indices in canonical order. `filter = {okV:Uint8Array, sph:Set<int>}`. A speech passes when `okV[speaker] || some okV[listener]`, and, if `sph.size`, when `speechSphere(D, si)` is in `sph`.
  - `castOf(D, idx) -> Int32Array`: sorted voice indices of every speaker and listener.
  - `scopeTitle(D, scope) -> string`: "Whole Bible", "Old Testament", "New Testament", the book name, the story title, the voice name, or "A ⇄ B".
  - `scopeKind(scope) -> 'story'|'book'|'testament'|'all'`. `voice` and `pair` count as `'book'`.
  - `baseDuration(words) -> number` = `clamp(0.35 + 0.12*sqrt(words), 0.35, 2.2)`
  - `TARGET = {story:30, book:75, testament:120, all:180}` (seconds at 1×)
  - `baseStarts(D, idx) -> Float64Array`, length n+1, cumulative base durations; `[n]` is the total.
  - `defaultFactor(total, kind) = Math.max(1, total / TARGET[kind])`. This is the spec's speed floor: a scope never plays slower than natural speed. The engine's clock runs at `factor × speed`.
  - `SPEEDS = [0.5, 1, 2, 4, 8]`
  - `speechSphere(D, si) -> int`:
    - the argmax of `spans[si][7]` when present;
    - otherwise the argmax of the pair `(speaker, first other listener)`'s `sph`;
    - otherwise the speaker's `sph`;
    - −1 when every count is zero.
  - `others(D, si) -> int[]`: the listeners minus the speaker.
  - `caption(D, si, level) -> {who, ref, ex}`, for `level` 0–3:
    - `who`: `"Jesus → Simon Peter"`; with more than 2 listeners, `"A → B, C +n"`; with none, `"Moses · to no one named"`.
    - `ref`: `"Genesis 22:7"`.
    - `ex`: the excerpt, at level 3 only.
  - `density(D, idx, bins) -> {count:Uint16Array, sph:Int8Array}`. `sph` per bin is the argmax of the summed speech sphere counts (or −1).
  - `ticks(D, idx) -> [{k, label}]`: book starts when `idx` spans more than one book, otherwise chapter starts.
  - `parsePlayHash(D, hashStr) -> {scope, s, g, cap, at}|null`, and `playHash(D, scope, opts) -> string`. Forms:
    - `play=all|ot|nt|book:GEN|story:S001|voice:<id>|pair:<id>.<id>`
    - `s ∈ SPEEDS`, snapped to the nearest
    - `g` is 0/1
    - `cap` is 0–3, clamped
    - `at` is clamped to `[0, n-1]` by the caller
    - Book codes are `books[i].u` (USFM); voice ids are `voices[i].id`.

- [ ] **Step 1: Write `tests/fixture.mjs`.** It is a hand-made `D` with:
  - 3 books (2 OT, 1 NT) and 5 voices with `sph`;
  - 3 pairs;
  - 8 spans, covering:
    - one self-addressed speech;
    - one with no listeners;
    - one with 3 listeners;
    - one with no 8th field;
    - one with a 150-word count;
  - 2 stories and a `spanStory` array.
- [ ] **Step 2: Write the failing tests** in `tests/play-core.test.mjs` (`node:test`, `node:assert/strict`, loading the module with `createRequire`):
  - `baseDuration`: `0 → 0.35`, `4 → 0.59`, `11251 → 2.2` (within 1e-9)
  - `defaultFactor`: `(536, 'book') ≈ 7.147`; `(0.59, 'book') === 1` (the floor)
  - `scopeSpans: real Genesis`: on the real `data/rel.json`, `{t:'book', b:0}` gives 611 speeches and `castOf` gives 103.
  - `scopeSpans: real whole Bible`: 6485 speeches and cast 1230. NT is 1790 (cast 317) and OT is 4695.
  - `scopeSpans: filter can empty a scope`: the fixture with `okV` all zero gives length 0.
  - `scopeSpans: filter keeps a speech when only a listener matches`
  - `speechSphere: own field`, and `speechSphere: fallback` (a span with no 8th field uses the pair's argmax)
  - `caption`:
    - names, `+n`, and the no-listener wording above;
    - level 0 gives empty strings;
    - level 3 includes `ex`.
  - `density`: 8 spans in 4 bins sums to 8.
  - `ticks`: a multi-book scope gives book labels.
  - `parsePlayHash: good`: `play=book:GEN&s=4&g=1&cap=2&at=5` → `{scope:{t:'book',b:0}, s:4, g:1, cap:2, at:5}`
  - `parsePlayHash: bad input`: `book:XYZ` → null; `story:S999` → null; `s=3` → 4; `cap=9` → 3; no `play` → null.
  - `playHash` round-trips every scope type.
- [ ] **Step 3: Run them to verify they fail.** Run `node --test tests/`. Expected: cannot find `../src/play-core.js`.
- [ ] **Step 4: Implement `src/play-core.js`** as an IIFE with no DOM and no THREE.
- [ ] **Step 5: Run the tests to verify they pass.** Run `node --test tests/`. Expected: all pass.
- [ ] **Step 6: Commit.**
  ```bash
  git add src/play-core.js tests/fixture.mjs tests/play-core.test.mjs
  git commit -m "Relationships Play: scopes, timing, captions and links"
  ```

### Task 3: play-core: heat and memory

**Files:**
- Modify: `src/play-core.js`, `tests/play-core.test.mjs`

**Interfaces:**
- Produces `PLAY_CORE.createMemory(D, idx) -> M`:
  - `M.nodeHeat`, `M.edgeHeat`: `Float32Array` (N, E), the displayed values.
  - `M.fire(k)`: fire the k-th speech of `idx`. It increments `count` for the speaker, the others and each speaker–listener pair edge, and sets their heat to 1. Returns `{from:int, to:int[], edges:int[], ripple:bool}`.
  - `M.step(dt, tau, paused, tNow)`: heat decays toward the floor, `h = floor + (h − floor)·exp(−dt/tau)`.
    - `tau = Infinity` means no decay (Permanent).
    - When `paused`, there is no decay; the shown value is `h·(1 + 0.1·sin(2π·0.25·tNow))` for anything with a count above 0. This is the gentle breathing.
  - `floor(x) = count>0 ? 0.12 + 0.28·log1p(count)/log1p(maxCount) : 0`. `maxCount` is computed once over the **whole scope** (nodes and edges separately), so floors never shift mid-run.
  - `M.scrubTo(k)`: reset, then add the counts for speeches `[0, k)` with no heat spike (heat = floor).
  - `M.fired`: `Uint8Array(N)`, set for anything that has fired.
  - `AFTERGLOW = {short:1.0, medium:2.5, permanent:Infinity}`.
  - Edges are looked up through `pairOf` built from `D.pairs`.

- [ ] **Step 1: Write the failing tests:**
  - `memory: fire sets heat 1 and counts`
  - `memory: decay toward floor` (after 2.5 s with τ=2.5, heat ≈ floor + (1 − floor)·e⁻¹)
  - `memory: floor formula` (with maxCount 4, one count gives 0.12 + 0.28·log1p(1)/log1p(4))
  - `memory: permanent holds`
  - `memory: paused holds`
  - `memory: scrubTo equals firing then fully decaying`: counts and floors are identical after `scrubTo(5)` and after `fire(0..4)` plus a long decay.
  - `memory: self-address ripples`: fire the fixture's self-addressed speech. `ripple === true`, `to.length === 0`, and no edge heat changes.
- [ ] **Step 2: Run them to verify they fail.** Expected: `createMemory is not a function`.
- [ ] **Step 3: Implement `createMemory`.**
- [ ] **Step 4: Run them to verify they pass.**
- [ ] **Step 5: Commit** (`Relationships Play: heat and memory model`).

### Task 4: play-director: camera framing

**Files:**
- Create: `src/play-director.js`, `tests/play-director.test.mjs`

**Interfaces:**
- Produces `PLAY_DIRECTOR.createDirector({fov:42, minR:0.45, maxR:number, margin:1.35, hold:1.2, inner:0.7, change:0.35}) -> Dir`:
  - `Dir.update(points:[{p:[x,y,z], w:number}], tNow:number) -> {t:[x,y,z], r:number, changed:bool}`.
    - Target = weighted centroid.
    - Spread = the weighted RMS distance from the centroid, at least 0.08.
    - `r = clamp(spread·margin / tan(fov/2 in radians), minR, maxR)`.
  - Hysteresis: re-frame only when both of these hold:
    - a weight-1 point lies outside `inner × current frame radius` (frame radius = `r·tan(fov/2)`) of the current target, **or** the needed `r` differs from the current by more than 35%;
    - at least `hold` seconds have passed since the last change.
  - The first call always frames.
  - `Dir.reset()`.
- The weights come from the engine (Task 9): current speech speaker and listeners 1; the next two speeches 0.5; anything fired in the last 3 s 0.25.

- [ ] **Step 1: Write the failing tests:**
  - `director: first call frames`
  - `director: two close points push in` (r clamps to 0.45)
  - `director: far points pull out` (points at ±1 give r = maxR when maxR = 2.75)
  - `director: holds inside hysteresis` (a second update within 1.2 s, or with a point inside the inner 70%, gives `changed === false`)
  - `director: reframes after hold when a point leaves`
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run them to verify they pass.**
- [ ] **Step 5: Commit** (`Relationships Play: camera director`).

### Task 5: play-director: gather layout

**Files:**
- Modify: `src/play-director.js`, `tests/play-director.test.mjs`

**Interfaces:**
- Produces `PLAY_DIRECTOR.gatherLayout(D, cast:Int32Array, edges:int[], iters=400) -> Float32Array(cast.length*3)`. It is deterministic, with no `Math.random`.
  - Seed: each cast voice's real `p`, shrunk toward the cast centroid by 0.35. This keeps the rough orientation.
  - Forces: repulsion between all cast pairs, plus springs along `edges` (pair indices whose both ends are in the cast) with rest length 0.12.
  - Re-centre on the centroid and scale to radius `min(0.9, 0.25 + 0.03·sqrt(cast.length))`.

- [ ] **Step 1: Write the failing tests:**
  - `gather: deterministic` (two runs are identical)
  - `gather: fits radius` (max distance from the centroid ≤ the formula + 1e-6)
  - `gather: keeps orientation`: in the fixture, the voice with the highest real `y` still has a `y` above the centroid.
  - `gather: 28 voices under 50 ms` (`performance.now()`)
- [ ] **Step 2: Run them to verify they fail.**
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run them to verify they pass.**
- [ ] **Step 5: Commit** (`Relationships Play: gather layout`).

### Task 6: Scene hooks

**Files:**
- Modify: `src/scene.js`
- Modify: `build.py` (insert `play-core.js`, `play-director.js`, `play-fx.js` and `play-ui.js` after `ui.js`, each through `script(read(...))`). Create empty stubs for `play-fx.js` and `play-ui.js` now so the build works.

**Interfaces:**
- Produces on `window.REL_SCENE` (`R`):
  - `R.three = {THREE, scene, camera, renderer, U}`, and `R.pos`, the live `Float32Array(N*3)` node positions.
  - `R.setPositions(Float32Array|null)`: overwrites the node positions **and** the thread endpoints (`ep`), and marks both attributes for update. `null` restores the saved originals. Pulses read from `R.pos`, not `V[i].p`.
  - `R.setHeat(nodeHeat|null, edgeHeat|null)`: new `aHeat` attributes on nodes and edges. With heat set, the shader uses `alpha·max(heat, aAlpha)` and brightens the core by heat. `null` zeroes them and restores the current behaviour.
  - `R.setColourMode('voices'|'spheres'|'heat')`:
    - `voices` = role colours, the current behaviour;
    - `spheres` = stars take `SPH_COL[argmax(v.sph)]` (grey when none), and threads take `ecSph`;
    - `heat` = uniform `uHeatMode=1`. The shader colours by heat along `#1B2A8A → #2FD3FF → #FFFFFF` (0 → 0.5 → 1).
  - `R.setCamTarget([x,y,z], r)`: sets `T`. While the camera is pulling out (`T.r > C.r`), the radius eases at `1 − 0.05^dt` instead of `1 − 0.0015^dt`.
  - `R.setDrift(bool)`: when true, `T.th += dt·0.035` every frame, ignoring `lastInteract`.
  - `R.onManualCamera(fn)`: called on drag-orbit, pinch, wheel and `zoomAt`.
  - `R.onFrame(fn(dt, tSec))`: called each tick before render.
  - `R.setRenderHook(fn(renderer, scene, camera)|null)`: replaces `renderer.render` when set.
  - `R.getLabelsFn()`: returns the current `labelFn`.
  - `R.HOME_R()`, which exposes the existing function.

- [ ] **Step 1: Write the failing browser check.**
  - Add `.claude/launch.json` at the repo root, with config `relationships`: `python3 -m http.server 8765 --directory presentation/relationships`, port 8765. Don't commit it.
  - Build and open the page.
  - Run `['setHeat','setColourMode','setCamTarget','setPositions','onFrame','setRenderHook','onManualCamera','getLabelsFn'].every(k=>typeof REL_SCENE[k]==='function')`. Expected: `false`.
- [ ] **Step 2: Implement the hooks in `scene.js`.** Keep every current code path identical when no hook is set.
- [ ] **Step 3: Verify the hooks.**
  - Run `python3 build.py`, reload, and rerun the expression. Expected: `true`.
  - Then `REL_SCENE.setColourMode('heat'); REL_SCENE.setHeat(new Float32Array(1257).fill(.5), null)` turns the stars cyan.
  - `setHeat(null,null); setColourMode('voices')` restores them.
- [ ] **Step 4: Run the exploration regression check.**
  - Take screenshots at load and after opening `#v=` for a known voice (e.g. Abraham), on the old build and the new one. For the old build, save `git show HEAD~:presentation/relationships/index.html` to the scratchpad and serve it on another port.
  - They should match by eye.
  - The console shows no errors.
  - Word search `joy`, a filter change, and a panel open/close all still work.
- [ ] **Step 5: Commit** (`Relationships Play: scene hooks`, adding `src/scene.js build.py src/play-fx.js src/play-ui.js`).

### Task 7: Bolts, rings and ripples

**Files:**
- Modify: `src/play-fx.js`

**Interfaces:**
- Consumes `R.three`, `R.pos`, `R.onFrame`.
- Produces `window.PLAY_FX = createFx(R)`:
  - `fire(fromIdx, toIdxs:int[], colour:[r,g,b], tSec, life)` → a bolt with a fork per listener;
  - `ring(i, colour, tSec)`: the shock ring at charge;
  - `ripple(i, colour, tSec)`;
  - `clear()`;
  - `stats() -> {live, pool:160}`.
- Bolt timeline on screen time: charge 0–80 ms (ring only), then strike 80–220 ms.
  - During the strike the path is rebuilt 3 times (at 80, 127 and 173 ms) from a seeded jitter of 12 segments, with perpendicular offsets up to 6% of the length, tapering at both ends.
  - After 220 ms it settles onto the straight thread and fades out.
- Bolt `life`: 0.9 s normally, 0.3 s when the engine reports more than 60 speeches per second (Task 9 passes it). When the pool is full, recycle the **oldest** bolt.
- Geometry: one `BufferGeometry` for all 160 × 12 segments as camera-facing ribbons, two triangles per segment. The ribbons are built in the vertex shader from `position`, `aNext` and `aSide`. Width: core 1.5 px white-hot, glow 6 px in `colour`. Additive blending.
- Rings and ripples: one `Points` pool of 64, with radius and alpha animated in the shader. A ripple is 3 expanding rings 120 ms apart.

- [ ] **Step 1: Write a debug harness.** `PLAY_FX.fire(REL_DATA.spans[0][0], REL_DATA.spans[0][1], [1,.4,.3], performance.now()/1000, .9)` from the console. Before you implement, expect `PLAY_FX` to be undefined.
- [ ] **Step 2: Implement `play-fx.js`.**
- [ ] **Step 3: Verify.**
  - Build and reload, then run the harness. A bolt draws God → Creation, flickers, and settles, with no errors. Screenshot it.
  - `for(let k=0;k<400;k++)PLAY_FX.fire(...)`, then `PLAY_FX.stats().live === 160`.
  - `PLAY_FX.ripple(...)` draws rings.
- [ ] **Step 4: Commit** (`Relationships Play: bolts, rings and ripples`).

### Task 8: Bloom

**Files:**
- Modify: `src/play-fx.js`

**Interfaces:**
- Produces `PLAY_FX.setBloom(on:bool)` and `PLAY_FX.stats().bloom`, `.frameMs`. Bloom installs itself through `R.setRenderHook` and removes itself on `setBloom(false)`.
- Pipeline:
  1. Render the scene to a full-res target.
  2. Bright-pass (luminance > 0.6) to a half-res target.
  3. Separable Gaussian blur, horizontal then vertical, at half res (9 taps).
  4. Composite to the screen: scene + bloom × 0.9, clamped to 1.
- Auto-off: track the frame time as an EMA. If it stays above 22 ms for 2 s, call `setBloom(false)` and set `stats().bloom='auto-off'`. Never turn it back on in that run.

- [ ] **Step 1: Check the current state.** Before you implement, `PLAY_FX.setBloom` is undefined.
- [ ] **Step 2: Implement bloom.**
- [ ] **Step 3: Verify.**
  - With `setBloom(true)` and bolts firing, there's a visible glow and no errors.
  - `setBloom(false)` restores the plain render.
  - Exploration mode never calls it, so the page looks identical before Play starts.
- [ ] **Step 4: Commit** (`Relationships Play: bloom`).

### Task 9: The engine, cinema mode and transport

**Files:**
- Modify: `src/play-ui.js`, `src/shell.html` (`#cinema` layer: title card, caption, transport, cog button, end card, auto-camera pill, big ▶), `src/app.css`
- Modify: `src/ui.js`:
  - add `window.REL_UI = {st, okV, okE, apply, closePanel, showCast}`;
  - `showCast(mask:Uint8Array)` sets node targets 1 for the cast and 0.03 otherwise, and threads among the cast at their base. It holds until the next `apply()`.
  - The first line of the global `keydown` handler becomes `if (window.REL_PLAY && REL_PLAY.active()) return;`.

**Interfaces:**
- Consumes everything above.
- Produces `window.REL_PLAY`:
  - `start(scope, {speed=1, gather=false, cap=3, at=0, paused=false})`
  - `exit()`, `active()`
  - `debug() -> {k, n, t, paused, speed, factor, cam:'auto'|'free', live, bloom}`
- The engine runs on `R.onFrame`. It advances `tBase += dt·factor·speed` (dt is already clamped to 0.05 by the scene) and fires every speech whose `baseStarts[k] <= tBase`.
- For each fire:
  - `memory.fire(k)`;
  - `fx.ring`, then after 80 ms `fx.fire` or `fx.ripple`, in the colour for the current colour mode: role colour, `SPH_COL[speechSphere]`, or white-hot for Heat.
  - Bolt `life` is 0.3 s when `factor·speed / mean base duration > 60` per second, otherwise 0.9 s.
- Each frame:
  - `memory.step(dt, AFTERGLOW[setting], paused, t)`, then `R.setHeat(memory.nodeHeat, memory.edgeHeat)`;
  - feed the director with the weights from Task 4 and call `R.setCamTarget` only when `changed`.
- Entering:
  1. `requestFullscreen().catch(()=>{})`.
  2. `body.classList.add('cinema')`: this hides the header, rail, legend, panels and labels.
  3. Close any panel.
  4. Turn on bloom.
  5. Turn on drift.
  6. Set node targets so the cast is 1 and others are 0.04.
  7. Run the opening beat (2.5 s at any speed). The director frames the whole cast once (`maxR = R.HOME_R()`), and cast stars sit at heat 0.15 ("waiting").
  8. Show the title card, lower third: `"Genesis"` / `"611 conversations · 103 voices · in Bible order"`. It fades in at 0.4 s and out at 2.1 s.
  9. Fire the first bolt at 2.5 s.
- Pause (Space): freezes `tBase`. Step (← →, PageUp/PageDown): `memory.scrubTo(k±1)` then fire it.
- Speed (↑ ↓): moves through `SPEEDS`.
- Manual camera: `R.onManualCamera` → `cam='free'`, and the "Auto camera" pill shows. Tapping it, or pressing Play after a pause, sets it back to auto and resets the director.
- Ending:
  - The director frames every `memory.fired` star at weight 1 and holds.
  - The end card shows `"Genesis: 611 conversations, 103 voices"` with **Play again** · **Choose another** · **Explore**.
  - Explore = `exit()` + `REL_UI.showCast(memory.fired)`.
- Exit:
  - Restore labels, colour mode, heat (null), positions (null), bloom off, drift off;
  - `REL_UI.apply(false)`, exit full screen.
  - `Esc` pauses first; a second `Esc` exits.
- Interruptions:
  - On `fullscreenchange` to not-full-screen, and on `visibilitychange` to hidden: pause.
- Transport layout (spec §Transport):
  - ▶/❚❚ · ‹ › · speed · current `"Genesis 22:7 · Isaac → Abraham"` · ⚙.
  - The density bar is a `<canvas>` from `density(D, idx, 120)`, each bin tinted with its `SPH_COL`, with tick marks from `ticks`.
  - Dragging scrubs: on pointermove, `memory.scrubTo(k)` and `tBase = baseStarts[k]`, with no bolts while dragging.
- Auto-hide: the transport and ⚙ show on mouse move, tap or key, and hide after 2.5 s idle while playing. They stay visible while paused.

- [ ] **Step 1: Write the failing check.** With `REL_PLAY.start({t:'book', b:0})` from the console, expect `REL_PLAY` to be undefined.
- [ ] **Step 2: Implement it.**
- [ ] **Step 3: Verify in the browser.**
  - (a) Start Genesis. The title card shows `611 conversations · 103 voices · in Bible order`, bolts start after about 2.5 s, and the camera moves without jumps.
  - (b) After 10 s, `REL_PLAY.debug().k > 0`, and `factor` ≈ 7.15.
  - (c) Space pauses: `k` stays put for 3 s and the afterglow breathes.
  - (d) → advances `k` by 1.
  - (e) `document.exitFullscreen()` → `debug().paused === true`.
  - (f) Hide the tab for 5 s (`document.dispatchEvent(new Event('visibilitychange'))` with the page backgrounded via a new tab), return, and `debug().live <= 160` with no burst.
  - (g) Scrub to the middle → no bolts while dragging, and the memory glow matches.
  - (h) End to the end card → Explore leaves the cast lit and panels work.
  - (i) The whole Bible at 8×: `debug().live` stays at 160 or below, and frame time is logged.
  - Screenshot the opening, mid-run and end card.
- [ ] **Step 4: Commit** (`Relationships Play: engine, cinema mode and transport`).

### Task 10: Ways in: picker, search, panels and links

**Files:**
- Modify: `src/play-ui.js`, `src/shell.html` (a ▶ Play button in `#top .tb`, before List; `#play-picker`), `src/app.css`, `src/ui.js` (search and panels)

**Interfaces:**
- Consumes `REL_UI.okV`, `REL_UI.st`, `PLAY_CORE.scopeSpans`, `parsePlayHash`, `playHash`.
- Produces `REL_PLAY.openPicker()` and `REL_PLAY.hits(q) -> [{t:'play', scope, n:'▶ Play Genesis'}]` (books and stories whose normalised name starts with or contains `q`; at most 2).
- Picker tabs: Whole Bible · Old Testament · New Testament · Book (canonical list) · Story (a searchable list of stories with `n > 0`, grouped by book).
  - Hide the Story tab when `D.stories` is missing or empty.
  - Each row shows its speech count under the current filters ("Apply current filters" is on). A count of 0 greys the row, with the tooltip "No conversations match your filters", and it can't be started.
- `P` key (not typing, not in cinema) opens the picker.
- In `ui.js`:
  - `search()` appends `REL_PLAY.hits(q)` after voice hits;
  - `choose()` handles `t:'play'` by calling `REL_PLAY.start(h.scope)`.
- Panels: the voice panel gets "▶ Play their conversations" (`{t:'voice', v}`), and the pair panel gets the same with `{t:'pair', v:a, w:b}`. Each is placed under the panel's stats row.
- Links:
  - On load, if `parsePlayHash(location.hash)` returns non-null, call `start(scope, {...opts, paused:true})` and show the big ▶. Clicking it requests full screen and plays.
  - While cinema is active, write the `#play=` hash with `replaceState`; restore the previous hash on exit.

- [ ] **Step 1: Write the failing check.** Press `P` → no picker.
- [ ] **Step 2: Implement it.**
- [ ] **Step 3: Verify in the browser.**
  - `P` opens the picker; Story → "God Creates" plays.
  - Search "genesis" shows "▶ Play Genesis".
  - The voice panel for Abraham has the Play link, and it plays only his speeches (`debug().n` equals his speech count from the panel).
  - Filter Women plus a story with no women shows a greyed row.
  - `#play=story:S001&s=2&cap=1` opens paused with a big ▶ and speed 2×.
  - `#play=book:XYZ` opens normal exploration.
  - Serve an old `rel.json` (strip `stories`, `spanStory` and the 8th fields into a scratch copy, then build to a scratch `index.html`): the Story tab is hidden, Spheres colour still works, and the console is clean.
- [ ] **Step 4: Commit** (`Relationships Play: picker, search, panel and link entry`).

### Task 11: The cog, captions, labels and keys

**Files:**
- Modify: `src/play-ui.js`, `src/shell.html`, `src/app.css`

**Interfaces:**
- Settings, with their defaults:
  - captions: 3
  - labels: `'speaking'`
  - arrangement: `'keep'`
  - colour: `'voices'`
  - afterglow: `'medium'`
  - camera: `'auto'`
  - speed: 1
  - filters: `'apply'`
- Every change applies live, with no restart.
- Opening ⚙ (top right) pauses auto-hide.
- Gather is disabled (greyed, with the title "The cast here is the whole map") when `scopeKind` is `all` or `testament`.
- Captions (lower third):
  - Show `caption(D, si, level)`. At level ≥ 2 the reference is in small caps; at level 3 the excerpt is in italic serif, with the credit "NLT © Tyndale House Foundation" in small type.
  - Show the caption only when the next speech is at least 0.6 s of screen time away (`(baseStarts[k+1] − baseStarts[k]) / (factor·speed) >= 0.6`). Otherwise show the current book and chapter (`"Genesis 22"`).
  - Portrait phones get 70% type size.
- Star labels: set through `R.labelsFor` while in cinema (save the old one with `R.getLabelsFn()` and restore it on exit):
  - `speaking` = the current speaker and listeners `{i, hi:1}`, whose opacity follows `memory.nodeHeat`;
  - `cast` = the top 24 of the cast by words;
  - `off` = `[]`.
- Filters `'ignore'` passes `null` as the filter to `scopeSpans`; changing it restarts the scope at the same `k`, clamped.
- Keys in cinema:
  - Space: play/pause
  - ← → and PageUp/PageDown: step
  - ↑ ↓: speed
  - `C`: cycles captions 3→0→1→2→3
  - `G`: gather (ignored when disabled)
  - `H`: toggles the Heat colour
  - `,`: opens the cog
  - `Esc`: pause, then exit

- [ ] **Step 1: Write the failing check.** `,` in cinema → no cog.
- [ ] **Step 2: Implement it.**
- [ ] **Step 3: Verify in the browser.**
  - Each setting changes live.
  - At whole-Bible 1×, the caption mostly shows book and chapter; at story 1×, it shows names, reference and excerpt with the NLT credit.
  - `C` cycles captions, `H` toggles heat, and PageDown steps.
  - The cog is greyed for Gather on the whole Bible.
  - Screenshot each colour mode.
- [ ] **Step 4: Commit** (`Relationships Play: cog, captions, labels and keys`).

### Task 12: Gather the cast in the page

**Files:**
- Modify: `src/play-ui.js`

**Interfaces:**
- Consumes `PLAY_DIRECTOR.gatherLayout`, `R.setPositions`, `R.pos`.
- On a gather toggle-on, or a scope start with gather:
  - compute the layout for `castOf(idx)` with the cast-internal pair edges;
  - tween all cast positions from the current to the gathered ones over 1.2 s (ease-in-out cubic), calling `R.setPositions` each frame. Non-cast stars keep their place.
  - Toggling off, or exiting, tweens back over 1.2 s, then `R.setPositions(null)`.
- While gathered, the director frames the whole gathered cast (all cast points at weight 1), and the bolt endpoints read `R.pos`.

- [ ] **Step 1: Write the failing check.** `G` in a story → stars don't move.
- [ ] **Step 2: Implement it.**
- [ ] **Step 3: Verify in the browser.**
  - Story "God Creates" + `G`: the cast slides together in about 1.2 s, the threads follow the stars every frame (no stray lines), and bolts land on the moved stars.
  - `G` again slides them back.
  - Exit mid-gather → the exploration map is exactly as before (spot-check `R.pos` against `V[i].p` for 5 voices).
- [ ] **Step 4: Commit** (`Relationships Play: gather the cast`).

### Task 13: README, full regression and performance pass

**Files:**
- Modify: `README.md`: a Play mode section (ways in, keys, links, settings, the "in Bible order" note), a Tests section with both commands, and `tools/stories.py` in the Build block.
- Modify: the spec's `Status:` line, changed to "built" with the date.

- [ ] **Step 1: Run all the tests.** `node --test tests/ && python3 -m unittest discover -s tests -p 'test_*.py'`. Expected: all pass.
- [ ] **Step 2: Rebuild everything.** `python3 tools/build_data.py && node tools/layout.mjs && python3 build.py`. Expected: the counts printed in Task 1, and `index.html` under 3.2 MB.
- [ ] **Step 3: Run the exploration regression check.** This is the Task 6 Step 4 checklist, plus the verse pop-up, video pop-up, list view, `F`, `L`, `E`, `/` and Esc with Play never started. The console is clean.
- [ ] **Step 4: Run the performance check.**
  - Whole Bible at 8× for 30 s.
  - Log the frame time from `REL_PLAY.debug()`, `live` and `bloom`.
  - Expected: mean frame time ≤ 16.7 ms on this Mac, or bloom shows `'auto-off'` and the run stays smooth.
- [ ] **Step 5: Run the mobile check.** At a 375×812 viewport, cinema mode works in portrait, captions are smaller, and the transport is tappable.
- [ ] **Step 6: Commit** (`Relationships Play: README and final checks`). Deploying with `./deploy.sh` is Nathaniel's call; ask first.
