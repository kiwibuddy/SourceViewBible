#!/usr/bin/env python3
"""Build the word index for SourceView Relationships' word search into words.js.

Every word form (lower case, common words like "the" left out) maps to the verses it
appears in and, inside each verse, the speech (span) it belongs to, plus its count and
how often it carries each sphere flag. Positions are not stored, so the text can't be
rebuilt from the index. Speech numbering matches data/rel.json (spans sorted by first word).

    python3 tools/build_words.py            # after tools/build_data.py
"""
import collections
import json
import pathlib
import sqlite3

HERE = pathlib.Path(__file__).resolve().parent.parent
GH = pathlib.Path.home() / "Documents/GitHub/SourceViewBible"
DB = GH / "Datasets/en/unified/sourceview.sqlite3"
SPHERES = ["family", "economics", "government", "religion", "education", "communication", "celebration"]
STOP = set("""a about above after again against all am an and any are as at be because been before being below between both
but by can could did do does doing down during each few for from further had has have having he her here hers herself him
himself his how i if in into is it its itself just me more most my myself nor of off on once only or other our ours ourselves
out over own same she should so some such than that the their theirs them themselves then there these they this those through
to too under until up very was we were what when which while whom why will with would you your yours yourself yourselves
s t ll re ve d m o don won isn aren wasn weren didn doesn haven hasn shouldn wouldn couldn ain us unto upon""".split())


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

    # verses in canonical order
    verses, vindex = [], {}
    for b, c, v in con.execute("select book_ref, chapter, verse from words where verse is not null group by book_ref, chapter, verse order by min(monad)"):
        vindex[(b, c, v)] = len(verses)
        verses.append((bidx[b], c, v))

    # each speech's verse range, then which speeches touch each verse (ordered by speech number)
    rng = {}
    for bso, b, c, v in con.execute("select bso_id, book_ref, chapter, verse from words where bso_id is not null and verse is not null order by monad"):
        si = span_of.get(bso)
        if si is None:
            continue
        vi = vindex[(b, c, v)]
        lo, hi = rng.get(si, (vi, vi))
        rng[si] = (min(lo, vi), max(hi, vi))
    overlap = collections.defaultdict(list)
    for si in sorted(rng):
        lo, hi = rng[si]
        for vi in range(lo, hi + 1):
            overlap[vi].append(si)

    # postings: form -> {(verse, slot): count}, and sphere flags per form
    post = collections.defaultdict(collections.Counter)
    sph = collections.defaultdict(lambda: [0] * 7)
    total = collections.Counter()
    skipped = 0
    q = ("select lower(coalesce(token, surface)), book_ref, chapter, verse, bso_id, "
         + ",".join(SPHERES) + " from words order by monad")
    for row in con.execute(q):
        tok, b, c, v, bso = row[:5]
        if v is None or not tok or not tok.isalpha() or len(tok) < 2 or tok in STOP:
            skipped += 1 if v is None else 0
            continue
        vi = vindex[(b, c, v)]
        si = span_of.get(bso) if bso is not None else None
        slot = 0
        if si is not None and si in rng:
            slot = overlap[vi].index(si) + 1
        post[tok][(vi, slot)] += 1
        total[tok] += 1
        for k in range(7):
            if row[5 + k]:
                sph[tok][k] += 1

    # encode
    forms = sorted(post, key=lambda f: (-total[f], f))
    W = []
    for f in forms:
        prev, parts = 0, []
        for (vi, slot), n in sorted(post[f].items()):
            p = b36(vi - prev) + ("." + b36(slot) if slot else "") + (":" + b36(n) if n > 1 else "")
            parts.append(p)
            prev = vi
        W.append([f, total[f], sph[f], ",".join(parts)])
    # verses as per-book chapters with verse runs; speech verse ranges as delta pairs
    vk, cur = [], None
    for b, c, v in verses:
        if not vk or vk[-1][0] != b:
            vk.append([b, []])
        chs = vk[-1][1]
        if not chs or chs[-1][0] != c:
            chs.append([c, []])
        chs[-1][1].append(v)
    def runs(nums):
        out, i = [], 0
        while i < len(nums):
            j = i
            while j + 1 < len(nums) and nums[j + 1] == nums[j] + 1:
                j += 1
            out.append(f"{nums[i]}-{nums[j]}" if j > i else str(nums[i]))
            i = j + 1
        return ",".join(out)
    vk = [[b, [[c, runs(vs)] for c, vs in chs]] for b, chs in vk]
    sr, prev = [], 0
    for si in range(len(spans)):
        if si not in rng:          # a speech with no verse-numbered words: no verses to overlap
            sr.append("x")
            continue
        lo, hi = rng[si]
        sr.append(b36(lo - prev) + "." + b36(hi - lo))
        prev = lo
    data = {"verses": vk, "spanVerses": ",".join(sr), "words": W,
            "note": "Word forms by verse and speech, no positions. SourceView unified database v1.1.0; NLT."}
    js = "window.REL_WORDS=" + json.dumps(data, separators=(",", ":")) + ";\nif(window.__relWordsReady)window.__relWordsReady();\n"
    (HERE / "words.js").write_text(js, encoding="utf-8")
    print(f"{len(W)} word forms, {sum(len(post[f]) for f in post)} postings, {len(verses)} verses, "
          f"words without a verse skipped: {skipped}, words.js {len(js.encode()) / 1e6:.2f} MB")
    for f in ("joy", "love", "fear", "faith"):
        print(f, total[f], [SPHERES[k] + ":" + str(sph[f][k]) for k in range(7)][:3])


if __name__ == "__main__":
    main()
