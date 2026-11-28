#!/usr/bin/env python3
"""Export the numbers and the voice network the YouVersion deck draws.

Reads the unified SourceView database and the SourceView Together conversation
precompute, and writes data/stats.json and data/network.json beside this folder.
Every figure on a slide comes from one of these two files, so a rebuild can never
drift from the data.

    python3 tools/prep_data.py [--db PATH] [--conversations PATH]
"""
import argparse
import json
import pathlib
import sqlite3

HERE = pathlib.Path(__file__).resolve().parent.parent
DEFAULT_DB = pathlib.Path.home() / "Documents/GitHub/SourceViewBible/Datasets/en/unified/sourceview.sqlite3"
DEFAULT_CONV = pathlib.Path.home() / "Documents/GitHub/SVB-Reader/assets/data/conversations.json"

SPHERES = ["family", "economics", "government", "religion", "education", "communication", "celebration"]


def one(cur, sql, *args):
    return cur.execute(sql, args).fetchone()[0]


def stats(db: pathlib.Path) -> dict:
    con = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    cur = con.cursor()
    out = {"source": str(db.name)}
    out["words"] = one(cur, "select count(*) from words")
    roles = dict(cur.execute("select coalesce(role,''), count(*) from words group by role").fetchall())
    out["role_words"] = {
        "god": roles.get("god", 0),
        "lead": roles.get("lead", 0),
        "support": roles.get("support", 0),
        "narrator_span": roles.get("narrator", 0),
        "unspanned": roles.get("", 0),
    }
    out["voiced_words"] = out["role_words"]["god"] + out["role_words"]["lead"] + out["role_words"]["support"]
    out["spans"] = one(cur, "select count(*) from bso")
    out["spans_with_audience"] = one(cur, "select count(distinct bso_id) from bso_actants where type_id=2")
    out["speakers"] = one(cur, "select count(distinct actant_id) from bso_actants where type_id=1")
    out["audiences"] = one(cur, "select count(distinct actant_id) from bso_actants where type_id=2")
    out["speakers_with_words"] = one(cur, "select count(distinct speaker_actant_id) from words where speaker_actant_id is not null")
    out["speaker_listener_pairs"] = one(cur, """select count(*) from (select distinct s.actant_id, r.actant_id
        from bso_actants s join bso_actants r on s.bso_id=r.bso_id and s.type_id=1 and r.type_id=2)""")
    out["professions"] = one(cur, "select count(distinct profession_id) from professions")
    out["chronologies"] = one(cur, "select count(distinct chronology_id) from chronologies")
    out["natures"] = one(cur, "select count(distinct nature_id) from natures")
    out["books"] = one(cur, "select count(distinct book_ref) from words")
    out["sphere_words"] = {s: one(cur, f"select count(*) from words where {s}>0") for s in SPHERES}
    out["words_with_any_sphere"] = one(cur, "select count(*) from words where " + "+".join(SPHERES) + ">0")
    out["gender_voiced_words"] = dict(cur.execute(
        "select gender, count(*) from words where role in ('god','lead','support') group by gender").fetchall())
    out["top_voices"] = [
        {"name": n, "role": r, "words": w}
        for n, r, w in cur.execute(
            """select speaker, role, count(*) w from words where role in ('god','lead','support')
               group by speaker_actant_id order by w desc limit 12""")
    ]
    for name in ("God", "Jesus"):
        key = name.lower()
        out[f"{key}_words"] = one(cur, "select count(*) from words where speaker=?", name)
        out[f"{key}_books"] = one(cur, "select count(distinct book_ref) from words where speaker=?", name)
        out[f"{key}_by_sphere"] = {
            s: one(cur, f"select count(*) from words where speaker=? and {s}>0", name) for s in SPHERES
        }
    out["divine_books"] = one(cur, "select count(distinct book_ref) from words where role='god'")
    # Matthew 4:6, Satan quoting Psalm 91:11-12 (the deck's attribution example)
    out["mat_4_6_speakers"] = [r[0] for r in cur.execute(
        "select distinct speaker from words where book_ref='Mat' and chapter=4 and verse=6 and speaker is not null")]
    out["satan_words"] = one(cur, "select count(*) from words where speaker='Satan'")
    out["devotions"] = one(cur, "select count(*) from sphere_devotions")
    out["devotions_with_video"] = one(cur, "select count(*) from sphere_devotions where youtube_url is not null and youtube_url!=''")
    con.close()
    return out


def network(conv: pathlib.Path) -> dict:
    data = json.loads(conv.read_text(encoding="utf-8"))
    voices = data["voices"]
    names = sorted(voices, key=lambda n: -voices[n].get("words", 0))
    index = {n: i for i, n in enumerate(names)}
    nodes = [
        {
            "n": n,
            "c": voices[n].get("color", "blue"),
            "g": voices[n].get("group", ""),
            "w": voices[n].get("words", 0),
            "t": voices[n].get("turns", 0),
            "s": len(voices[n].get("storyIds", [])),
            "f": int(str(voices[n].get("firstStoryId") or "S0")[1:] or 0),
        }
        for n in names
    ]
    pairs = {}
    for n in names:
        for sw in voices[n].get("spokeWith", []):
            m = sw.get("name")
            if m not in index or m == n:
                continue
            a, b = sorted((index[n], index[m]))
            pairs[(a, b)] = max(pairs.get((a, b), 0), int(sw.get("count", 1)))
    edges = [[a, b, c] for (a, b), c in sorted(pairs.items(), key=lambda kv: -kv[1])]
    top = [
        {"a": names[a], "b": names[b], "turns": c} for a, b, c in edges[:10]
    ]
    return {"meta": data.get("meta", {}), "nodes": nodes, "edges": edges, "top_pairs": top}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", type=pathlib.Path, default=DEFAULT_DB)
    ap.add_argument("--conversations", type=pathlib.Path, default=DEFAULT_CONV)
    a = ap.parse_args()
    (HERE / "data").mkdir(exist_ok=True)
    s = stats(a.db)
    (HERE / "data/stats.json").write_text(json.dumps(s, indent=2), encoding="utf-8")
    net = network(a.conversations)
    (HERE / "data/network.json").write_text(json.dumps(net, separators=(",", ":")), encoding="utf-8")
    print(json.dumps({k: s[k] for k in ("words", "voiced_words", "spans", "speakers", "audiences",
                                         "speaker_listener_pairs", "god_words", "jesus_words",
                                         "divine_books", "mat_4_6_speakers")}, indent=1))
    print("network:", len(net["nodes"]), "nodes", len(net["edges"]), "edges; top pairs:", net["top_pairs"][:5])


if __name__ == "__main__":
    main()
