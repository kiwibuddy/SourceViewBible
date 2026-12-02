# SourceView Relationships: Play mode ("Lightning")

Status: built 2026-12-01 (plan: docs/superpowers/plans/2026-12-01-relationships-play-mode.md) · designed 2026-11-30
Applies to: `presentation/relationships/` (live at https://sourceview-relationships.vercel.app)

## Intent

Press Play and watch the Bible's conversations happen. Every speech becomes a bolt of light from the speaker to the people they speak to. Stars flare and cool down, and the web of relationships builds up as you watch, like lightning or a live brain scan. Play it for the whole Bible, a testament, a book, or one story.

**Why:** presentation and visual exploration. The main goal is a "wow" moment on a big screen (the YouVersion meeting, talks, demos), followed by people exploring it themselves. It runs **full screen and cinematic by default**. A small cog lets the presenter adjust what shows without leaving the moment.

## Goals

1. One button starts a full-screen, cinematic playback of the speeches in a chosen scope: Whole Bible, Old/New Testament, a book, or a story.
2. Before the first bolt, the **cast** of the scope (everyone who speaks or is spoken to in it) is visible. Everyone else nearly disappears.
3. Each speech is drawn as lightning from speaker to listener(s), then fades into a glowing "memory" that builds up over the run.
4. The camera works like a director. It zooms in for small, close exchanges, pulls back for crowds or speakers far apart, and never jerks.
5. Pause, step, change speed and scrub at any point.
6. A cog in the top right (shown when the mouse moves or the screen is tapped, hidden while playing untouched) holds the settings: captions, labels, arrangement (keep places or gather the cast), colour, afterglow, camera.

## Non-goals (v1)

- Historical chronology. Order is **Bible (canonical) order**, the order the speeches already sit in. Chronological journeys from SourceView Together (Gospels, David's life) are a possible v2.
- Sound or music. *(Superseded 2026-12-01: an original soundtrack now plays with Play; see `src/play-music.js` and the README.)*
- Video export. Screen recording covers it for now.
- New Bible text. Captions use what the page already has: names, references and the existing short excerpts.
- Changes to the saved 3D layout (`tools/layout.mjs` output).

## Anti-goals (a failure even if it works)

- **Inventing relationships.** A bolt is drawn only for a real speech in the data, from its real speaker to its real listener(s).
- **Motion sickness.** No fast cuts, no camera whip, no strobing.
- **Noise at whole-Bible scale.** The whole-Bible run must still read as structure (regions lighting, a web forming), not just flicker.
- **Implying "real time" means history.** Wording says "in Bible order".
- **Looking finished but breaking the existing page.** Exploration mode, filters, panels, word search and links all keep working as they do now.

## What already exists (and what this builds on)

- `data/rel.json` → `spans`: 6,485 speeches already in canonical order. Each is `[speaker, [listeners], book, "c:v", words, role, excerpt]`. 574 have no named listener and 556 have several.
- `pairs` (1,612 threads) and `voices` (1,257, each with a fixed 3D position `p`).
- `src/scene.js`: three.js r149 classic build. Stars are one `Points` draw, threads are one `LineSegments` draw with additive blending, and there are travelling pulses. The camera eases toward a target (`T.t`, `T.r`) and already has `flyTo`, `home`, `zoomAt` and screen insets.
- `src/ui.js`: filters, hash links (`#v=`, `#p=`, `#w=`), full screen (`F`), panels and verse pop-up.
- **Stories:** SourceView Together's `assets/data/SegmentTitles.json` (SVB-Reader repo) has 365 named stories with book and verse range (e.g. S001 "God Creates", Gen 1:1–2:25). A first test placed 6,390 of 6,485 speeches in a story. The rest are half-verse bounds (`19:8a`/`19:8b`) and the two stories that cross books, both fixable.

Measured on the data:

| Scope | Speeches | Cast |
|---|---|---|
| Story (median / max) | 13 / 75 | 7 / 28 |
| Genesis | 611 | 103 |
| Whole Bible | 6,485 | 1,257 |

A story's cast is usually spread out on the map. The median cast radius is about 0.34 of the sky's radius and the 90th percentile is about 0.93, because God and Jesus sit near the centre and talk to everyone. **So with "keep places", the camera frames the current exchange, not the whole cast.**

## Approaches considered

| | What it is | Trade-off |
|---|---|---|
| **A. Keep places** | Stars stay where they are; the camera frames whoever is talking. | Honest and repeatable. The same "brain", different regions firing. Spread-out casts mean more zooming out. |
| **B. Gather the cast** | For the chosen scope, the cast slides into a compact local arrangement, then slides back after. | Intimate and readable for stories. Positions change between scopes, so the "one map" feeling is lost. |
| C. Separate 2D timeline view | Flat diagram outside the 3D sky. | Rejected: loses the wow and duplicates the page. |

**Decision (Nathaniel):** build both A and B and switch between them in the cog. **Default: A (Keep places)**, because the brain-scan idea depends on a fixed map. B is greyed out for Whole Bible and Testament, since the cast there is the whole map.

## The experience

### Entering

- A **▶ Play** button in the top bar (and key `P`) opens a small **scope picker**: Whole Bible · Old Testament · New Testament · Book (list) · Story (searchable list of the 365, grouped by book). The search box also offers books and stories as "▶ Play Genesis".
- When a voice or conversation panel is open, it gets a "▶ Play their conversations" link (scope = that voice's or pair's speeches). *(Builder's call whether this lands in v1 or v1.1.)*
- Choosing a scope enters **cinema mode**:
  - Request browser full screen.
  - Hide the header, filter rail, legend, panels and labels.
  - Show the transport and cog briefly, then fade them out.

### Opening beat (about 2.5 s at any speed)

1. Everything not in the cast fades to about 4%.
2. The camera settles on the cast.
3. A title card fades in, lower third: **"Genesis"** · "611 conversations · 103 voices · in Bible order".
4. Cast stars glow faintly, waiting.
5. The card fades and the first bolt fires.

### Each speech: the bolt

Speech `s` fires at its start time:

1. **Charge (0–80 ms).** The speaker star brightens and a small shock ring expands from it.
2. **Strike (80–220 ms).**
   - A jagged bolt jumps from speaker to each listener.
   - The bolt has a white-hot core and a glow in the speaker's colour. It is rebuilt 2–3 times in this window to flicker, then settles onto the straight thread.
   - Several listeners: the bolt **forks**.
   - No named listener: a **ripple** spreads from the speaker instead (the "spoke to the crowd / to no one named" case).
3. **Afterglow.** The thread and both stars carry **heat**, which spikes on the strike and decays (time constant around 2.5 s of screen time).
4. **Memory.** They never fall fully dark. Anything that has fired keeps a floor glow that grows with how often it has fired: `floor = 0.12 + 0.28·log1p(count)/log1p(maxCount)`. By the end, the web that happened is visible.

Heat is what makes it look like a brain scan. In the "Heat" colour setting, stars and threads move along a ramp (deep blue → cyan → white) by heat, instead of using voice colours.

### Styles (added 2026-12-01, after Nathaniel watched the first build)

Lightning alone felt too loud, so the strike became one of three styles (cog "Style", key `S`):

- **Messages** (default): a soft bubble with a short trail glides from the speaker to each listener, staggered like a group message, and lands with a small notification ping. The speaker sends with a tiny pulse instead of the big shock ring. Talking to oneself loops out and back to the speaker, like a note to self, and "to no one named" drifts out and dissolves.
- **Neural**: a faint, slightly curved pathway lights up with an impulse running along it, ending in a soft synapse flash. Self-talk gives two soft pulses at the speaker.
- **Lightning**: as described below.

The auto camera moves more in every style:
- a slow orbit (about 0.085 rad/s) with a gentle tilt
- a turn of up to 1.1 rad at a time to see each exchange side-on, eased over about 2 s
- tighter framing that reacts sooner, with a minimum frame so self-talk doesn't dive onto one star
- a slow 8% push-in across each speech when speeches come slower than 4 a second

**The anticipating camera (replaces the first reactive fix, 2026-12-01).** The reactive version snapped and pumped, so it was replaced:
- Each frame the camera plans from the speeches it knows are coming (`plan` in `play-director.js`).
- **Weights:** upcoming exchanges ramp in over 1.8 s of screen time and count fully for the last 0.6 s before they start. Finished ones fade over 1.2 s.
- **Where it looks:** the centre leans toward what's coming. The distance is wide enough for each exchange in proportion to its weight, so a far jump eases the camera out before it happens and back in afterwards.
- **Tilt and turn:** big jumps tilt the view up to see across. The orbit turns part of the way to see the exchange, or the coming jump, side-on, and keeps a slow drift.
- **Springs:** every move (centre, distance, turn, tilt) runs on critically damped springs, solved exactly, so moves ease in and out with no overshoot or snaps.
- **Zoom angle:** zoom is planned for the angle actually on screen.
- **Fast runs** (whole Bible, testaments) look about 14 speeches ahead and 8 behind instead of a fixed 1.8 s. When more than 8 speeches are in view, the zoom fits about 85% of them rather than every outlier, so the camera follows the story under way.
- **Effect, measured:** in the whole Bible, the typical camera distance during the New Testament went from 2.02 to 0.61 (close in 83% of the time instead of 0%), and during the Old Testament from 1.60 to 0.89.
- **Removed:** the per-speech push-in, the forced re-frames and the fast zoom-out.
- **Measured at 60 fps:** speaker and listeners are fully on screen 100% of the time in Sodom & Gomorrah and Genesis, and 98% in Jeremiah, the jumpiest book.
- **Cinema** still clears the hidden filter rail's sideways offset and keeps the picture above the captions.

### Timing

- Each speech has a **base duration** at 1×: `d = clamp(0.35 + 0.12·√words, 0.35, 2.2)` seconds. Longer speeches hold a little longer, and the Sermon on the Mount (11,251 words) can't stall the run.
- Start times are cumulative: `start[k+1] = start[k] + d[k] / speedFactor`.
- **Visual effects run on screen time, not on the schedule.** So at high speed, bolts overlap naturally. That overlap is what turns the whole-Bible run into a storm.
- **Default speed per scope**, so a run feels right without touching anything:

| Scope | Target length at 1× |
|---|---|
| Story | about 20–40 s |
| Book | about 60–90 s |
| Testament | about 2 min |
| Whole Bible | about 3 min |

- Speed buttons are relative to that default: ½× · 1× · 2× · 4× · 8×.
- **Pause** freezes the schedule but keeps the afterglow breathing gently, so it stays alive on screen.
- **Step** (← →) jumps to the previous/next speech and fires it.
- **Scrub:** dragging the bar rebuilds the memory glow up to that point instantly (sum of counts so far) and fires no bolts while dragging.

### The camera director (Keep places)

Each frame:

1. Build a weighted set of points: the **current speech's** speaker + listeners (weight 1), the **next two speeches** (0.5), and anything that fired in the **last ~3 s** (0.25).
2. Target = weighted centroid. Radius = the weighted spread × a margin, converted to camera distance. Clamp between the existing zoom limits (0.45 and the home distance).
3. **Hysteresis**, so it doesn't twitch:
   - Re-frame only when a new point leaves the inner 70% of the current frame, or the needed radius changes by more than 35%.
   - Hold each framing at least 1.2 s of screen time.
4. Ease with the scene's existing damping, slower when pulling out than when pushing in, so zooming out feels like taking a breath.
5. A slow orbit drift continues throughout, so the 3D depth stays visible.

Results:

- Two close voices → tight push in.
- A cross-map exchange (God ↔ a prophet far away) → smooth pull back.
- At whole-Bible speed the set is large, so the camera mostly holds wide and drifts.

**Manual override.** Dragging, pinching or scrolling hands the camera to the presenter. A small "Auto camera" pill appears, and tapping it (or pressing Play after a pause) gives control back.

### Gather the cast (option B)

- On scope start (or when toggled mid-run), compute a compact layout **for the cast only**:
  - Run a small force layout in the browser over the cast's threads in the scope (≤ 28 voices for stories, low hundreds for big books; about 400 iterations runs fast enough).
  - Seed it from the real positions shrunk toward their centroid, so the rough orientation is kept: God stays "above" if God was above.
- Tween cast stars and their threads to the new positions over 1.2 s, and back on exit or toggle-off.
- **Implementation note:** threads currently store fixed endpoints (`ep` filled once from `voices[i].p`). In B, thread endpoints must follow the star positions each frame while tweening, and while gathered.
- The camera frames the whole gathered cast. It is compact, so this is close.

### Captions and labels (cog)

- **Captions** (lower third): Off · Names ("Jesus → Simon Peter") · Names + reference · **Names + reference + excerpt** (default).
  - Excerpts are **on by default** (Nathaniel, 2026-11-30). The site is an unlisted, noindex demo, not a public publication, and this view is also meant to be shown to Tyndale. The excerpt is the existing ~16-word NLT quotation for that speech, ending in "…" when the speech runs longer, so it never reads as the whole speech.
  - The caption carries the same small credit as the verse pop-up: "NLT © Tyndale House Foundation".
  - Captions appear only when the next speech is at least ~0.6 s of screen time away (at high speed they would be unreadable). Otherwise the caption shows the **current book and chapter**.
- **Star labels:** Off · **Speaking now** (default: labels flash on with the strike and fade with the heat) · Whole cast.

### The cog (top right)

- Visible whenever the transport is visible: on mouse move, tap or key press. Hidden after 2.5 s of no input while playing. Always visible while paused.
- Opening it pauses auto-hide. Changes apply live, with no restart.

| Setting | Options (default **bold**) |
|---|---|
| Captions | Off · Names · Names + reference · **+ Excerpt** |
| Star labels | Off · **Speaking now** · Whole cast |
| Name hold | Short (1.5 s) · **Medium (4 s)** · Long (10 s): how long a name stays after that person last took part (added 2026-12-01; names had pulsed) |
| Arrangement | **Keep places** · Gather the cast |
| Colour | **Voices** · Spheres · Heat |
| Afterglow | Short · **Medium** · Permanent |
| Camera | **Auto** · Free |
| Speed | ½× · **1×** · 2× · 4× · 8× |
| Filters | **Apply current filters** · Ignore filters |

"Apply current filters" means a run respects the existing filter rail, so "Women" + Play Genesis plays only the conversations a woman is part of. Thread visibility already follows this rule.

### Transport (bottom, minimal)

```
▶︎/❚❚   ‹  ›   1×   Genesis 22:7 · Isaac → Abraham        [⚙]
▁▂▅▃▁▁▇▆▂▁▃▅▂▁▁▂▆▇▃▁▁▂▅▃  (density of speeches, book or chapter ticks; drag to scrub)
```

The density bar is a histogram of speeches across the scope, tinted by sphere. It doubles as a map of where the conversation is busy.

### Ending

- After the last speech, the camera pulls back to frame everything that fired and holds on the finished web.
- The end card reads "Genesis: 611 conversations, 103 voices", with **Play again** · **Choose another** · **Explore** (leave cinema mode, with the fired cast left focused so people can click in).

### Keys and presenter clickers

| Key | Action |
|---|---|
| Space | play / pause |
| ← → | step |
| PageUp / PageDown | step (so a presentation clicker works) |
| ↑ ↓ | speed |
| C | cycle captions |
| G | gather toggle |
| H | heat colour |
| `,` | open the cog |
| Esc | pause, then a second press leaves cinema mode |

### Links

`#play=story:S001`, `#play=book:GEN`, `#play=nt`, `#play=all`. Optional extras:

- `&s=4` (speed)
- `&g=1` (gather)
- `&cap=0..3`
- `&at=<speech index>` (start point)

Opening such a link shows the scope's first frame paused, with a big ▶. Browsers require a click before going full screen.

## What Play leaves out (decided by Nathaniel, 2026-12-01)

Play is about people speaking to each other. It leaves out two kinds of narrator-marked speech:
- **The editorial voice:** a voice most of whose speeches are psalm titles at "verse 0". That's the Compiler: 117 speeches, including the note at Psalm 72:20.
- **Whole-book letters:** a speech that is a whole book on its own. That's each New Testament letter (Romans to Jude, Hebrews' "Preacher" included).

Their books (21) and stories (21) are hidden from the picker, search and panel links. Narrator-marked lines inside a scene stay, like the Choir in Song of Songs.

Counts: whole Bible 6,347 speeches (was 6,485), Old Testament 4,578, New Testament 1,769, Psalms 150. The explorer is unchanged.

## Data changes

- `tools/build_data.py` (or a new `tools/build_stories.py`) reads SVB-Reader `assets/data/SegmentTitles.json` and adds to `rel.json`:
  - `stories: [{id, t, b, c1, v1, c2, v2}]` (365 rows, a few KB)
  - `spanStory: Int16Array-like list` mapping each speech to its story, or −1
- Path is configurable, defaulting to `~/Documents/GitHub/SVB-Reader`.
- **Half-verse bounds:** `8a` counts as an upper bound at verse 8; `8b` as a lower bound at verse 8. A speech in a split verse goes to the earlier story.
- **Two stories cross books:** 1 Sam 31 → 2 Sam 2:7, and 1 Kgs 22:41 → 2 Kgs 3:27. Handle both.
- Report how many speeches end up unassigned.
- No new Bible text.

**Calls made after the builder review** (Nathaniel can overturn any of these):

- **Empty stories are hidden.** About 28 stories, mostly Paul's letters and the law sections, get no speeches, because each letter counts as one speech and lands in the letter's first story. The story picker hides them.
- **Speed has a floor.** 21 books have a single speech, so the per-scope default speed never runs faster than natural speed. A one-speech book plays as one slow strike, not a blink.
- **The bolt pool holds at extreme speeds.** At whole-Bible 8× (about 290 speeches per second):
  - strikes shorten to about 0.3 s, and the pool recycles the oldest bolt first;
  - heat and memory still count every speech, so the picture stays accurate even when not every bolt is drawn.

**Decided: each speech's own sphere (Nathaniel, 2026-11-30).**

- **Done (2026-12-01).** Each `spans` row now has an 8th field: the speech's 7 sphere word counts, in `spheres` order (e.g. Gen 1:3 → `[0,4,0,0,0,0,4]`).
  - All 7 counts are kept, not only the top sphere, because most speeches touch 3–4 spheres (only 45 touch none). It adds about 120 KB (`rel.json` 1.74 → 1.83 MB).
  - Checked: every other part of `rel.json` is unchanged, including every star's 3D position. Each voice's sphere totals equal the sum of its speeches' counts, co-speakers included (137 speeches have more than one speaker; the row names the first). The rebuilt page loads with no console errors.
- Bolts in Spheres colour, the density bar's tint and sphere filtering then use the speech's own sphere.
- Stories go into the same pipeline: `build_data.py` (or a helper it calls) reads `SegmentTitles.json`.
- **The rebuild runs locally**, where the database lives (`~/Documents/GitHub/SourceViewBible/Datasets/en/unified/sourceview.sqlite3` and `build/metadata/`). A local Claude session runs it, so there's no hand-off to Nathaniel:

  ```
  python3 tools/build_data.py
  node tools/layout.mjs
  python3 build.py
  ```

- **`layout.mjs` must be re-run after every `build_data.py` run.** `build_data.py` rewrites `rel.json` without positions. The layout is deterministic, so the same data gives the same map.
- A cloud session can't reach the database, so data changes belong in a local session.
- **Fallback:** if `spans` rows lack the 8th field (an old `rel.json`), play mode falls back to the pair's dominant sphere, so the page never breaks.

## Rendering notes (builder's latitude within these)

- **Bolts:** WebGL lines are always 1 px, so bolts need camera-facing **ribbons** (quads) for thickness, or a core line plus glow sprites along the path. Use a fixed pool (about 160 bolts × 12 segments) in one buffer, with no allocation per speech.
- **Glow/bloom:** r149 no longer ships `examples/js`, so `UnrealBloomPass` can't be loaded the classic way. Write a small bloom of your own (bright-pass → two blur passes at half resolution → additive composite), only in cinema mode, and turn it off automatically on weak GPUs or phones (frame time > 22 ms for 2 s).
- **Heat:** one `Float32Array` per star and per thread, updated per frame, feeding the existing `aHi` / `aAlpha` attributes plus a new heat attribute.
- **Performance target:** 60 fps on a recent laptop driving a projector at whole-Bible 8×. Peak is about 36 speeches per second at the whole-Bible default, so roughly 60–120 live bolts.
- Everything stays in the single self-contained `index.html` built by `build.py`, works offline, and needs no new libraries.

## Constraints

- No change to how exploration mode looks or behaves.
- Mobile works (portrait cinema mode with smaller captions), but tuning is for 16:9 laptop and projector.
- The Tyndale NLT API ends 1 Jan 2027. Play mode doesn't depend on it.
- Excerpts are fine for the unlisted demo and for showing Tyndale. The README's permission note still applies before the link is promoted publicly.
- David Joel Hamilton attribution is unaffected (play mode doesn't show sphere teaching).

## Left to the builder

Exact easing curves, bolt shape algorithm, colours of the heat ramp, layout of the scope picker, bloom parameters, and whether the panel "Play their conversations" links make v1.
