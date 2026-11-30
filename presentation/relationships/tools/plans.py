"""SourceView Together's reading plans and challenges, as lists of story indexes for Play mode.

Source: SVB-Reader assets/data/ReadingPlansChallenges.json ({"plans": [...], "challenges": [...]}, each with
"segments": {"Gen": {"segments": ["I001", "S001", ...]}}) and ChronologicalMappings.json (the reading order of a
chronological plan). The order follows SVB-Reader utils/planCatalog.ts: the chronological mapping first (only
stories the plan has), then any of the plan's stories the mapping leaves out, in book order. "I" segments are
book introductions and are dropped. Hidden plans match planCatalog.ts.
"""
import json
import pathlib

HIDDEN = {"SchoolYear2", "SchoolYear3", "test", "jesusFilm"}


def plan_order(raw, mappings):
    from_books = [s for v in (raw.get("segments") or {}).values() for s in (v or {}).get("segments", []) if s.startswith("S")]
    m = mappings.get(raw.get("chronologicalMapping") or "")
    mapped = [x["segmentId"] for x in (m or {}).get("segments", []) if str(x.get("segmentId", "")).startswith("S")]
    if not mapped:
        return from_books, False
    allowed = set(from_books)
    ordered = [s for s in mapped if s in allowed]
    if not ordered:
        return from_books, False
    seen = set(ordered)
    return ordered + [s for s in from_books if s not in seen], True


def build_plans(plans_json, mappings, stories):
    """-> [{"id", "t", "d", "k": "plan"|"challenge", "c": chronological?, "s": [story index, ...]}] (stories with no ids dropped)."""
    sidx = {s["id"]: i for i, s in enumerate(stories)}
    out = []
    for kind, key in (("plan", "plans"), ("challenge", "challenges")):
        for raw in plans_json.get(key, []):
            if raw["id"] in HIDDEN:
                continue
            ids, chrono = plan_order(raw, mappings)
            s, seen = [], set()
            for sid in ids:
                i = sidx.get(sid)
                if i is not None and i not in seen:
                    s.append(i)
                    seen.add(i)
            if s:
                out.append({"id": raw["id"], "t": raw["title"].replace("🎄", "").replace("🌟", "").strip(),
                            "d": raw.get("description", ""), "k": kind, "c": chrono, "s": s})
    return out


def load_plans(data_dir, stories):
    d = pathlib.Path(data_dir)
    pj, mj = d / "ReadingPlansChallenges.json", d / "ChronologicalMappings.json"
    if not pj.exists():
        return None
    mappings = json.loads(mj.read_text(encoding="utf-8")) if mj.exists() else {}
    return build_plans(json.loads(pj.read_text(encoding="utf-8")), mappings, stories)
