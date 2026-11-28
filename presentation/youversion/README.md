# SourceView × YouVersion · meeting deck

A live, presenter-driven deck for a meeting with YouVersion's leaders: what SourceView is, what it could look like inside the Bible App (concept mockups on 3D phones), Scripture integrity and AI, seven ways to work together, and a 90-day pilot ask. 30 slides plus 5 appendix slides, about 30 minutes.

## Present

- **Simplest:** double-click `index.html` (one self-contained file: everything inlines, so it works offline). Press `S` to start full screen.
- **With the clips:** double-click `present.command`. It serves this folder on http://localhost:8431 and opens the deck there. That's needed for the 20-second film on slide 6 (in `media/video/`, not committed; copy from `SVB-Reader/Marketing/ads/out/`) and for David Hamilton's teaching to play inside the deck on slide 17.
- **Two screens:** in Chrome, press `P`. The first time, Chrome asks to manage windows; allow it and press `P` again. The slides go full screen on the projector and the presenter view (this slide, the next, notes, clock and timer) fills the laptop. On one screen, `P` just opens the presenter window.

| Key | Does |
|---|---|
| → / space, ← | Next, previous (on slide 6 a click on the green button plays the film over the deck; Esc closes it) |
| `S` | Start from the first slide, full screen |
| `P` | Presenter window, linked to the slides |
| `O` | Every slide as a thumbnail; click one to show it |
| `N` | Speaker notes overlay |
| `G` | Jump to any slide |
| `R` | Replay the slide's animation (charts and 3D phones) |
| `B` or `.` | Black screen |
| `C` | Clean mode |
| `1`–`5` | Jump to a section |
| `?` | All keys |

`#12` at the end of the address opens slide 12. Speaker notes carry elapsed-time marks (0:00 to 29:00); the presenter view says whether you're ahead or behind.

## Share

Live at **https://sourceview-youversion.vercel.app** (anyone with the link can open it; search engines are told not to index it). After any change, run `./deploy.sh` to rebuild and republish. Only `index.html` and the 20-second film are uploaded; the prep brief, data and tools stay local.

## Rebuild

```bash
python3 tools/prep_data.py        # numbers + voice network from the SourceView DB and Together data
node tools/layout_network.mjs     # 3D layout for the constellation
python3 build.py                  # writes index.html
```

Edit the slides in `src/slides.html`, the look in `src/theme.css`, charts in `src/scenes.js`, sources behind every "Source" button in `src/sources.json`. Phones and screens are `src/phone3d.js` and `src/screens.js` (check them in `tools/phone-lab.html` over http). `node tools/qa.mjs http://127.0.0.1:PORT/index.html OUTDIR` screenshots every slide and reports console errors and overflow.

## Rules this deck follows

- Every number comes from `data/stats.json` (SourceView unified database v1.1.0) or a cited YouVersion source; the appendix lists them all.
- YouVersion-style screens are labelled "Concept" and never use YouVersion's logo or name on the screen.
- Sphere passages are credited "Sphere Key Passages · Nathaniel Baldock & David Joel Hamilton" (David has agreed to them being offered as plans).
- French is deliberately left out.
- `PREP-BRIEF.md` (private legal and financial notes) is gitignored. Don't commit or share it.
