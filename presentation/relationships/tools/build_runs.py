#!/usr/bin/env python3
"""Build the speaker layer for SourceView Relationships' verse pop-up into runs.js.

For every verse with speech in it, the speakers in reading order as runs: (speech number, how many
words). Each later run also carries the first two letters of the word it starts on, so the page can
re-anchor the colours when Tyndale's current NLT wording differs from the edition our tags were made
on (Exodus 3:16 now says "Yahweh", for example). No Bible text is stored: the pop-up fetches the words
from Tyndale's NLT API and paints them with these runs. Speech numbers match data/rel.json.

    python3 tools/build_runs.py            # after tools/build_data.py

Format, one string per book (rel.json book order), entries separated by ";":
    @<chapter>              chapter marker (base 36)
    <verse>=<speech>        the whole verse is one speech
    <verse>=<run>,<run>…    run = [speech].<words>[/<first two letters>]   (no speech = narration)
Verses that are narration only are left out.
"""
import collections
import json
import pathlib
import re
import sqlite3

HERE = pathlib.Path(__file__).resolve().parent.parent
GH = pathlib.Path.home() / "Documents/GitHub/SourceViewBible"
DB = GH / "Datasets/en/unified/sourceview.sqlite3"


def b36(n):
    n = int(n)
    if n < 0:
        raise ValueError(n)
    s = "0123456789abcdefghijklmnopqrstuvwxyz"
    out = ""
    while True:
        n, r = divmod(n, 36)
        out = s[r] + out
        if not n:
            return out


def main():
    con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
    rel = json.loads((HERE / "data/rel.json").read_text())
    books = rel["books"]
    bidx = {b["c"]: i for i, b in enumerate(books)}

    # speeches in the same order as rel.json (sorted by first word), checked against it
    spans = json.loads((GH / "build/metadata/spans.json").read_text())
    spans = spans if isinstance(spans, list) else list(spans.values())
    spans.sort(key=lambda s: s["first_monad"])
    assert len(spans) == len(rel["spans"]) and all(
        spans[i]["reference"] == rel["spans"][i][3] for i in range(0, len(spans), 97)), "span order differs from rel.json"
    span_of = {s["id"]: i for i, s in enumerate(spans)}

    verses = collections.OrderedDict()   # (book, chapter, verse) -> runs [speech, words, first two letters]
    odd = 0
    for surface, b, c, v, bso in con.execute(
            "select surface, book_ref, chapter, verse, bso_id from words where verse is not null order by monad"):
        fp = re.sub(r"[^0-9a-z]", "", (surface or "").lower())
        if not fp:
            odd += 1          # a word with no letters or digits would throw the page's word count off
        si = span_of.get(bso, -1) if bso is not None else -1
        runs = verses.setdefault((b, c, v), [])
        if runs and runs[-1][0] == si:
            runs[-1][1] += 1
        else:
            runs.append([si, 1, fp[:2]])

    per_book = [[] for _ in books]
    kept = multi = 0
    for (b, c, v), runs in verses.items():
        if not any(r[0] >= 0 for r in runs):
            continue
        kept += 1
        multi += len(runs) > 1
        per_book[bidx[b]].append((c, v, runs))

    out = []
    for entries in per_book:
        parts, cur = [], None
        for c, v, runs in sorted(entries, key=lambda e: (e[0], e[1])):
            if c != cur:
                parts.append("@" + b36(c))
                cur = c
            if len(runs) == 1:
                parts.append(f"{b36(v)}={b36(runs[0][0])}")
            else:
                parts.append(b36(v) + "=" + ",".join(
                    (b36(si) if si >= 0 else "") + "." + b36(n) + ("/" + fp if k else "")
                    for k, (si, n, fp) in enumerate(runs)))
        out.append(";".join(parts))

    data = {"b": out, "note": "Speaker runs per verse (speech number, word count), no text. SourceView unified database v1.1.0; NLT."}
    js = "window.REL_RUNS=" + json.dumps(data, separators=(",", ":")) + ";\nif(window.__relRunsReady)window.__relRunsReady();\n"
    (HERE / "runs.js").write_text(js, encoding="utf-8")
    print(f"{kept} verses with speech ({multi} with more than one run), words without letters: {odd}, "
          f"runs.js {len(js.encode()) / 1e3:.0f} KB")


if __name__ == "__main__":
    main()
