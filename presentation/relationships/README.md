# SourceView Relationships

Every voice in the Bible as a star and every conversation as a thread, in an interactive 3D constellation.
Live at **https://sourceview-relationships.vercel.app** (unlisted; search engines told not to index it).

- Filters: the four voice colours (plus "spoken to only"), gender, nature, sphere of life (and sphere-coloured threads), books and testaments, vocation, era, minimum words. A thread shows when either voice matches, so "Women" shows every conversation a woman is part of.
- Search (press `/`): voices, vocations and books. Choosing a voice flies to it and lights up its conversation partners.
- Click a star for the voice panel (stats, insights, who they spoke with, signature words, sphere fingerprint, where they speak, first words, longest speech, sphere key passages with David Hamilton's teaching). Click a thread for the conversation panel (balance, sphere mix, shared words, every speech in Bible order with Bible.com links).
- Word search: type any word ("joy", "faith", "king") and pick it from the suggestions. Stars resize by how often each voice says it, threads light where it passed between two voices, and a word panel shows who says it, who hears it, God / people / narrator, women and men, spheres, books, the busiest pairs and every verse it appears in (linked to Bible.com). Tap related forms (joyful, joyous) to fold them in. While a word is active, voice and conversation panels show that word in their speech. Links keep it: `#w=joy`. The index (`words.js`, 13,343 word forms) loads on the first word query and must sit beside `index.html`.
- Verse pop-up: tap any reference (a word's verses, a conversation's speeches, first words, longest speech, sphere key passages) to read the whole verse in place, with a verse either side, each voice in its colour and a small label where the speaker changes. `‹ ›` (or the arrow keys) step through the list it came from; Back or `Esc` closes it; Cmd/Ctrl-click still opens Bible.com. The words come from Tyndale's NLT API, fetched as the verse opens. The colours come from `runs.js` (SourceView's speaker runs per verse, 181 KB, no text), matched to Tyndale's words by word count and re-anchored on each run's first two letters where Tyndale has revised the wording since our edition (Exodus 3:16 now says "Yahweh").
- `L` list view, `F` fullscreen, `Esc` closes. Links keep state: `#v=<voice id>`, `#p=<id>.<id>`, plus filters.

## Build

```bash
python3 tools/build_data.py   # DB -> data/rel.json (voices, pairs, speeches, clouds, insights, sphere passages)
python3 tools/build_words.py  # DB -> words.js (word index for word search; no word positions, so no text)
python3 tools/build_runs.py   # DB -> runs.js (speaker runs per verse for the verse pop-up; no text)
node tools/layout.mjs         # 3D layout
python3 build.py              # one self-contained index.html
./deploy.sh                   # rebuild and publish
```

Verse text: the pop-up uses Tyndale's NLT API (api.nlt.to) anonymously (`NLT_KEY='TEST'` in `src/ui.js`): non-commercial use, up to 50 verses a request and 500 requests a day per visitor, no Bible text stored in the page. **Tyndale closes the API on 1 January 2027.** From then on the pop-up shows the speech excerpt and a Bible.com link on its own. Before then, pick a permanent source: bundled NLT text once Tyndale approves it, or YouVersion's Platform API if it carries the NLT.

Note: speech excerpts are short NLT quotations (about 16 words each, 6,485 speeches). That's beyond Tyndale's standard 500-verse permission, so before promoting the link publicly, get Tyndale's OK or switch the excerpts to references only.
