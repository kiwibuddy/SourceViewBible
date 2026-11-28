# SourceView × YouVersion deck: design and build plan

Approved by Nathaniel on 2026-11-28 (storyline "Yes, build it"; ask "start small, then a pilot";
David Hamilton has agreed to his 416 sphere passages being offered as YouVersion plans;
onboarding screens rebuilt in code from the on-disk designs; French left out entirely).

## Intent

A live, presenter-driven HTML deck for a meeting with YouVersion leaders. It helps them
understand the SourceView tools (Source View Bible 2016, SourceView Together 2025, and the
word-level dataset beneath both), shows concretely how SourceView could live inside the
YouVersion Bible App, and proposes a ladder of collaboration that starts small.

- **Audience:** YouVersion product, partnership and platform leaders. They know Bible
  licensing, engagement metrics and their own platform far better than we do.
- **Success:** they say yes to three things: SourceView reading plans, SourceView Together
  on YouVersion Platform, and a scoping session for a "Voices" pilot on the Gospels.
- **Non-goals:** no pricing, no valuation, no acquisition talk on slides (that lives in the
  private prep brief). No third SourceView app (two-apps rule).
- **Anti-goals:** claims we can't source; anything that reads as criticising YouVersion;
  a mockup that could be mistaken for a shipped YouVersion feature (every YouVersion-style
  screen is labelled "Concept"); YouVersion's logo or icon anywhere.

## Approaches considered

1. **Single self-contained HTML built by a Python script (chosen).** Same shape as the Kona
   engine: `build.py` inlines CSS, JS, three.js r149 (classic build), images as data URIs and
   the JSON data, so the file opens by double-click and works offline. Videos stay as
   `media/video/*.mp4` beside it (optional; posters fall back).
2. Multi-file site served over HTTP. Simpler to author, but breaks when opened as a file and
   needs a server on the day. Rejected.
3. Published Artifact. Good for sharing, but the deck imitates a real organisation's UI in
   concept mockups, so it stays a local file unless Nathaniel chooses to publish it.

## Brand

- Logos: `media/brand/sourceview-logo.png` (three speech bubbles: red, green, blue),
  `media/brand/sourceview-logo-460.jpg`, `media/brand/together-icon.png` (current Together icon).
- Palette (mirrors SVB-Reader `constants/Colors.ts`): bg `#F3F5F2`, surface `#FFFFFF`,
  ink `#101619`, mute `#5E6B70`, hair `#DFE5E0`, narrator `#3A4550`, divine `#C0261A`,
  principal/accent `#0E6B4C`, chorus `#1D46A8`, fills `#FBEDEB` / `#E9F4EF` / `#EBEFFA`,
  cream `#F2EAE0`, thread `#B4C0B8`. Dark-ground voices: narr `#AEBACB`, divine `#FF5A45`,
  prin `#46D9A0`, chor `#6BA9FF`. Night ground `#0C1412`.
- Type: display serif `Didot, 'Bodoni Moda', 'Bodoni 72', serif`; sans `Manrope`;
  labels `Manrope` uppercase, tracked; presenter UI mono `IBM Plex Mono`.
- Voice labels (from the app): The Narrator · God (God, Jesus, the Spirit) · Main characters ·
  Everyone else.
- Copy follows Nathaniel's voice rules: no em dashes in his words (NLT quotes keep theirs),
  one "not X but Y" at most, no signposting, plain asks.

## Stage and engine

1920×1080 stage scaled to the window (Kona `fit()`). Engine adapted from
`sphere-worldview-corpus/presentations/decks/kona-dts-biblical-worldview-2026-11/_build/engine.py`:
arrows/space, `S` start, `F` fullscreen, `R` replay, `P` presenter window, `O` overview,
linked windows (BroadcastChannel + postMessage), `N` notes, `G` grid, `?` help, `T` timer,
`B`/`.` blackout, `C` clean, `1`–`5` section keys, `#n` deep links, local video stage,
source modals, counters, touch swipe. Speaker notes live in `<aside class="notes">`.
Animated SVG charts use the NB scene engine (`src/scenes-engine.js`, `SCN.register`).

## Slides (ids are stable; 3D mounts are `<div class="gl" data-gl="…">`)

| # | id | What it shows | Visual |
|---|---|---|---|
| 1 | cover | Every voice in the Bible, in colour | 3D `cover`: three phones |
| 2 | red-letters | Red letters mark 41,866 words (5.5%); SourceView marks all 755,205 | SVG scene `scRed` |
| 3 | who-said-it | Psalm 91 was 2026's most searched passage; Matthew 4:6, Satan quotes it | bubbles build |
| 4 | sec-1 | 01 What SourceView is | section |
| 5 | two-apps | Two apps, one dataset | 3D `twoApps` |
| 6 | tour | How SourceView Together reads | 3D `tour` + video button |
| 7 | dataset | The dataset under the colours (counters) | counters |
| 8 | who-speaks | Who does the talking (role split + top voices) | SVG scene `scRoles` |
| 9 | constellation | 773 voices and who they talk to | 3D `constellation` |
| 10 | research | Built by many hands (40,000 hours, 7 intensives) | SVG scene `scIntensives` |
| 11 | spheres | Seven spheres on 96% of words | SVG scene `scSpheres` |
| 12 | sec-2 | 02 Inside the Bible App (concepts) | section |
| 13 | yv-voices | Voices, a reading mode | 3D `yvVoices` |
| 14 | yv-together | Read it together, take a colour | 3D `together` |
| 15 | yv-context | Every verse knows who said it | 3D `context` |
| 16 | yv-surfaces | Six surfaces, one layer | cards |
| 17 | sphere-plans | The Bible for your Monday: 8 sphere plans with David Hamilton | 3D `plans` |
| 18 | sec-3 | 03 Scripture integrity | section |
| 19 | ai-stance | You chose accuracy over a chatbot (15–60%) | SVG scene `scMisquote` |
| 20 | misattribution | Misquoting has a twin | cards |
| 21 | benchmark | A ground truth for who said it | SVG scene `scBench` |
| 22 | sec-4 | 04 Ways we could work together | section |
| 23 | ladder | Seven ways, from this month to the long term | SVG scene `scLadder` |
| 24 | fit | Already inside your Platform rules | checklist |
| 25 | languages | Tag once, carry it to other translations | SVG scene `scLang` |
| 26 | exchange | What each side brings | two columns |
| 27 | sec-5 | 05 A first step | section |
| 28 | pilot | A 90-day pilot | SVG scene `scPilot` |
| 29 | ask | Three yeses | big list |
| 30 | close | Every voice. Every word. | logo |
| 31–35 | appx-* | Data model, integration, numbers and sources, FAQ, licence shapes | appendix |

## Files and interfaces

```
presentation/youversion/
  build.py                 # assembles index.html (single file)
  index.html               # BUILD OUTPUT, open this
  present.command          # serves the folder on http://localhost:8431 (videos as textures)
  DESIGN.md · README.md
  data/stats.json · data/network.json · data/passages.json   # from tools/prep_data.py
  media/screens/*.jpg      # real app screenshots (1170×2532)
  media/brand/*            # logos
  media/video/*.mp4        # Remotion ads (gitignored)
  vendor/three.min.js      # three r149 classic build
  src/theme.css            # brand tokens, slide components, live-feature CSS
  src/slides.html          # every <section class="slide">
  src/engine.js            # deck engine (Kona port)
  src/scenes-engine.js     # NB scene engine (copied)
  src/scenes.js            # SCN.register(...) chart scenes
  src/screens.js           # window.SVScreens (Canvas 2D phone screens)   [Fable]
  src/phone3d.js           # window.SV3D (three.js phones + scene manager) [Fable]
  src/constellation.js     # SV3D.register('constellation', …)
  tools/phone-lab.html     # standalone harness for screens and 3D scenes  [Fable]
```

`build.py` writes, in order: `<script>window.SV_DATA={stats,network,passages}</script>`,
`<script>window.SV_IMG={id: dataURI}</script>` for every `media/screens/*.jpg` and
`media/brand/*`, three.min.js, screens.js, phone3d.js, constellation.js, scenes-engine.js,
scenes.js, engine.js.

**SVScreens** (`src/screens.js`): `W=1170, H=2532`; `list()`; `isAnimated(id)`;
`draw(id, ctx, t)` draws screen `id` at `t` seconds into a W×H 2D context. Photo screens use
`window.SV_IMG[id]` (ids = file names without `.jpg`) with a clean 9:41 status bar painted
over the top 141 px. Code screens: `onb-365`, `onb-voice`, `onb-friends`, `onb-habit`,
`onb-cast`, `onb-save` (the six onboarding screens), and concepts `yv-reader` (animated:
plain → red letters → voices), `yv-together-narr|god|main|else`, `yv-verse`, `yv-search`,
`yv-plan`.

**SV3D** (`src/phone3d.js`): one shared `THREE.WebGLRenderer`. `SV3D.register(name, factory)`;
`factory(api) → {scene, camera, update(t, dt), resize(w, h), dispose?}`;
`api = {THREE, env, makePhone(opts), screenTex(id), clock}`. On load it finds
`.gl[data-gl]`, and whenever a slide becomes `.active` it moves the canvas into that slide's
`.gl`, sizes it to the element's on-screen box × devicePixelRatio (cap 2), and runs that
scene from t=0. Pushes a replay into `window.__sceneReplays`. Does nothing in presenter or
overview windows (`?view=`) where `.gl` shows its `data-poster` image instead. `?export`,
`?still` and reduced motion render the settled frame once.

## Tasks

1. Data and assets (main session): done. `tools/prep_data.py`, `media/*`, `vendor/three.min.js`.
2. Screens and 3D phones (Fable subagent): `src/screens.js`, `src/phone3d.js`,
   `tools/phone-lab.html`. Done when each named scene renders in the lab with no console
   errors, phones read as photographic at 1920×1080, and every code screen matches the
   current SourceView Together design.
3. Engine, theme, slides, scenes, constellation, build (main session).
4. Private prep brief (main session): `PREP-BRIEF.md`, never committed.
5. Verification (main session): every slide at 1280×720, 1920×1080 and 390×844; scene
   frames; `P`, `O`, `N`, `G`, `B`, `T`, `C`, video stage; zero console errors.
