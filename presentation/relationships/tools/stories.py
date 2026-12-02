"""SourceView Together's 365 named stories, and which story each speech falls in.

Source: SVB-Reader assets/data/SegmentTitles.json ({"S001": {"book": ["Gen"], "ref": "1:1-2:25", "title": ...}}).
"I" segments are book introductions and are dropped. Two stories cross books (S096 1Sa 31 → 2Sa 2:7,
S115 1Ki 22:41 → 2Ki 3:27): "book" then lists both and the ref's end is in the second book.
Half verses: an upper bound "8a" includes verse 8; a lower bound "8b" excludes it, so a speech
in a split verse goes to the earlier story. A speech's position is its book and first verse.
"""
import json
import pathlib
import re

REF = re.compile(r"^(\d+):(\d+)([ab]?)-(?:(\d+):)?(\d+)([ab]?)$")


def parse_ref(ref):
    """'1:1-2:25' -> (1, 1, '', 2, 25, ''); '41:1-57' -> (41, 1, '', 41, 57, '')."""
    m = REF.match(ref.strip())
    if not m:
        raise ValueError(f"unrecognised story reference: {ref!r}")
    c1, v1, h1, c2, v2, h2 = m.groups()
    return int(c1), int(v1), h1, int(c2) if c2 else int(c1), int(v2), h2


def stories_from_segments(segments, books):
    bidx = {b["c"]: i for i, b in enumerate(books)}
    out = []
    for sid, s in segments.items():
        if not sid.startswith("S") or not s.get("ref"):
            continue
        c1, v1, h1, c2, v2, h2 = parse_ref(s["ref"])
        b, b2 = bidx[s["book"][0]], bidx[s["book"][-1]]
        out.append({"id": sid, "t": s["title"], "b": b, "c1": c1, "v1": v1, "b2": b2, "c2": c2, "v2": v2,
                    "h1": h1, "h2": h2, "n": 0})
    out.sort(key=lambda s: (s["b"], s["c1"], s["v1"], s["h1"]))
    return out


def load_stories(path, books):
    return stories_from_segments(json.loads(pathlib.Path(path).read_text(encoding="utf-8")), books)


def _pos(span):
    c, v = re.match(r"^(\d+):(\d+)", str(span[3])).groups()
    return span[2], int(c), int(v)


def assign(spans, stories):
    """Story index for each speech (or -1), and how many are unassigned. Fills each story's "n"."""
    for s in stories:
        s["n"] = 0
    out, unassigned = [], 0
    for sp in spans:
        p, hit = _pos(sp), -1
        for k, s in enumerate(stories):
            lo, hi = (s["b"], s["c1"], s["v1"]), (s["b2"], s["c2"], s["v2"])
            if (p > lo if s["h1"] == "b" else p >= lo) and p <= hi:
                hit = k
                break
        out.append(hit)
        if hit < 0:
            unassigned += 1
        else:
            stories[hit]["n"] += 1
    return out, unassigned


def public(stories):
    """The rows written to rel.json (half-verse marks are only needed for assignment)."""
    return [{k: s[k] for k in ("id", "t", "b", "c1", "v1", "b2", "c2", "v2", "n")} for s in stories]
