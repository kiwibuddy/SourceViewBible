# SourceView Relationships

Every voice in the Bible as a star and every conversation as a thread, in an interactive 3D constellation.
Live at **https://sourceview-relationships.vercel.app** (unlisted; search engines told not to index it).

- Filters: the four voice colours (plus "spoken to only"), gender, nature, sphere of life (and sphere-coloured threads), books and testaments, vocation, era, minimum words. A thread shows when either voice matches, so "Women" shows every conversation a woman is part of.
- Search (press `/`): voices, vocations and books. Choosing a voice flies to it and lights up its conversation partners.
- Click a star for the voice panel (stats, insights, who they spoke with, signature words, sphere fingerprint, where they speak, first words, longest speech, sphere key passages with David Hamilton's teaching). Click a thread for the conversation panel (balance, sphere mix, shared words, every speech in Bible order with Bible.com links).
- Word search: type any word ("joy", "faith", "king") and pick it from the suggestions. Stars resize by how often each voice says it, threads light where it passed between two voices, and a word panel shows who says it, who hears it, God / people / narrator, women and men, spheres, books, the busiest pairs and every verse it appears in (linked to Bible.com). Tap related forms (joyful, joyous) to fold them in. While a word is active, voice and conversation panels show that word in their speech. Links keep it: `#w=joy`. The index (`words.js`, 13,343 word forms) loads on the first word query and must sit beside `index.html`.
- Verse pop-up: tap any reference (a word's verses, a conversation's speeches, first words, longest speech, sphere key passages) to read the whole verse in place, with a verse either side, each voice in its colour and a small label where the speaker changes. `‹ ›` (or the arrow keys) step through the list it came from; Back or `Esc` closes it; Cmd/Ctrl-click still opens Bible.com. The words come from Tyndale's NLT API, fetched as the verse opens. The colours come from `runs.js` (SourceView's speaker runs per verse, 181 KB, no text), matched to Tyndale's words by word count and re-anchored on each run's first two letters where Tyndale has revised the wording since our edition (Exodus 3:16 now says "Yahweh").
- **Play mode** ("Lightning"): press **▶ Play** (or `P`) and pick Whole Bible, Old or New Testament, a book, or one of SourceView Together's stories. Every speech in the scope travels in Bible order from the speaker to the people spoken to, in one of three styles: **Messages** (default: a soft bubble glides along the thread and lands with a ping; talking to oneself loops out and back; "to no one named" drifts out and dissolves), **Neural** (a faint pathway with an impulse running along it to a soft flash) or **Lightning**. Stars and threads heat up as they fire and keep a lasting glow that grows with use, so the web of conversations builds up as you watch. It runs full screen: the camera frames whoever is talking, and a cog (top right, or `,`) sets captions (names, reference, the NLT excerpt), star labels, arrangement (keep places, or gather the cast together), colour (voices, spheres, heat), afterglow, camera and speed. It respects the current filters, so "Women" + Play Genesis plays only the conversations a woman is part of. Voice and conversation panels have "▶ Play their conversations", and search offers "▶ Play Genesis".
  - Soundtrack: an original score plays with Play, chosen by the scope's kind of writing (epic for the whole Bible and the testaments; law, history, wisdom, prophets, Gospels, Acts, letters, Revelation for books and stories). It fades in, fades out on pause, rotates to the next suitable track when one ends, and starts each run on a different track. The cog's Music row picks Auto, Off or one track; `M` mutes. Tracks are listed in `src/play-music.js`. "Covenant" (in `music/`) is an original score generated with vidIQ. Nine more by Kevin MacLeod (incompetech.com), under Creative Commons: By Attribution 4.0, are fetched into `music/library/` by `tools/fetch_music.sh` (kept out of git; `deploy.sh` runs it). Their credits show in the Play cog and the About panel.
  - What plays: Play is about people speaking to each other, so it leaves out the Compiler (the Psalm titles and the note at Psalm 72:20) and the New Testament letters, which the data stores as one speech per book (Romans to Jude, Hebrews included). Their books and stories don't appear in the picker. Narrator-marked lines inside a scene stay (the Choir in Song of Songs). The explorer still shows everyone.
  - Start and share: choosing a story, book or the whole Bible opens a start card (title, size, a big play button; Space or Enter plays). The end card's Share button gives a link with the scope, every setting (`st` style, `col` colour, `mu` music, `nh` name hold, `lb` labels, `ag` afterglow, speed, captions, gather) and the current filters; it opens on the same start card. Phones get the share sheet; computers copy the link.
  - Auto camera: no more than half a turn either side of its slow orbit (so it never spins round and round), at most one side-on turn every 2.5 s, and everyone whose name is showing stays in frame.
  - Names: with "Speaking now", a name stays steady for the cog's Name hold (Short 1.5 s, Medium 4 s, Long 10 s) after that person last spoke or was spoken to, then fades. Each new speech extends it, so names don't pulse. Up to 10 show, and people who keep speaking keep theirs first.
  - Keys: Space play/pause · `←` `→` or PageUp/PageDown step (a presentation clicker works) · `↑` `↓` speed · `M` music · `S` style · `C` captions · `G` gather · `H` heat colour · `,` settings · `Esc` pause, then leave.
  - Auto camera: a slow orbit with a gentle tilt, a turn to see each exchange side-on, tighter framing, and a slow push-in while each speech plays. Drag the bar to scrub.
  - Links: `#play=all`, `#play=ot`, `#play=nt`, `#play=book:GEN`, `#play=story:S001`, `#play=voice:<id>`, `#play=pair:<id>.<id>`, plus `&s=4` (speed), `&ga=1` (gather), `&cap=0..3`, `&at=<speech index>`. A link opens paused on the title, with a big ▶ (browsers need a click before full screen).
  - Order is the canonical order of the text, not history. Play never invents a relationship: every bolt is a real speech from its real speaker.
- `L` list view, `F` fullscreen, `Esc` closes. Links keep state: `#v=<voice id>`, `#p=<id>.<id>`, plus filters.

## Build

```bash
python3 tools/build_data.py   # DB -> data/rel.json (voices, pairs, speeches with their sphere counts, clouds, insights,
                              #   sphere passages, and the 365 stories from SVB-Reader's SegmentTitles.json via tools/stories.py)
python3 tools/build_words.py  # DB -> words.js (word index for word search; no word positions, so no text)
python3 tools/build_runs.py   # DB -> runs.js (speaker runs per verse for the verse pop-up; no text)
node tools/layout.mjs         # 3D layout
python3 build.py              # one self-contained index.html
./deploy.sh                   # rebuild and publish
```

Run `node tools/layout.mjs` after every `build_data.py` (it rewrites `rel.json` without positions; the layout is deterministic, so the map doesn't move). The database lives in the main SourceViewBible checkout, so data rebuilds run locally.

## Tests

```bash
node --test tests/*.test.mjs                          # Play mode logic: scopes, timing, memory, captions, links, camera, gather
python3 -m unittest discover -s tests -p 'test_*.py'  # story bounds and speech-to-story assignment
```

The 3D pieces (scene hooks, bolts, bloom, cinema mode) are checked in a browser: serve this folder (`python3 -m http.server`) and use `REL_PLAY.debug()` in the console.

Verse text: the pop-up uses Tyndale's NLT API (api.nlt.to) anonymously (`NLT_KEY='TEST'` in `src/ui.js`): non-commercial use, up to 50 verses a request and 500 requests a day per visitor, no Bible text stored in the page. **Tyndale closes the API on 1 January 2027.** From then on the pop-up shows the speech excerpt and a Bible.com link on its own. Before then, pick a permanent source: bundled NLT text once Tyndale approves it, or YouVersion's Platform API if it carries the NLT.

Note: speech excerpts are short NLT quotations (about 16 words each, 6,485 speeches). That's beyond Tyndale's standard 500-verse permission, so before promoting the link publicly, get Tyndale's OK or switch the excerpts to references only.
