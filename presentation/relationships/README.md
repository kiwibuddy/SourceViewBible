# SourceView Relationships

Every voice in the Bible as a star and every conversation as a thread, in an interactive 3D constellation.
Live at **https://sourceview-relationships.vercel.app** (unlisted; search engines told not to index it).

- Filters: the four voice colours (plus "spoken to only"), gender, nature, sphere of life (and sphere-coloured threads), books and testaments, vocation, era, minimum words. A thread shows when either voice matches, so "Women" shows every conversation a woman is part of.
- Search (press `/`): voices, vocations and books. Choosing a voice flies to it and lights up its conversation partners.
- Click a star for the voice panel (stats, insights, who they spoke with, signature words, sphere fingerprint, where they speak, first words, longest speech, sphere key passages with David Hamilton's teaching). Click a thread for the conversation panel (balance, sphere mix, shared words, every speech in Bible order with Bible.com links).
- `L` list view, `F` fullscreen, `Esc` closes. Links keep state: `#v=<voice id>`, `#p=<id>.<id>`, plus filters.

## Build

```bash
python3 tools/build_data.py   # DB -> data/rel.json (voices, pairs, speeches, clouds, insights, sphere passages)
node tools/layout.mjs         # 3D layout
python3 build.py              # one self-contained index.html
./deploy.sh                   # rebuild and publish
```

Note: speech excerpts are short NLT quotations (about 16 words each, 6,485 speeches). That's beyond Tyndale's standard 500-verse permission, so before promoting the link publicly, get Tyndale's OK or switch the excerpts to references only.
