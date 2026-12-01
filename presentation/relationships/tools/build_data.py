#!/usr/bin/env python3
"""Export everything the SourceView Relationships page needs into data/rel.json.

Sources (all local): the unified SourceView database, its metadata exports
(actants, spans, lookups) and the 416 sphere passages linked to speech spans.
Each spans row: [speaker, [listeners], book, "c:v", words, role, excerpt, sphere word counts (7, in SPHERES order),
[co-speakers]]; the last only when a speech has more than one speaker ("Moses and Aaron said").
Run tools/layout.mjs afterwards to add 3D positions (this script writes rel.json without them).

    python3 tools/build_data.py [--db PATH] [--meta DIR]
"""
import argparse
import collections
import json
import pathlib
import re
import sqlite3
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import stories as story_mod  # noqa: E402
import plans as plan_mod  # noqa: E402

HERE = pathlib.Path(__file__).resolve().parent.parent
GH = pathlib.Path.home() / "Documents/GitHub/SourceViewBible"
SPHERES = ["family", "economics", "government", "religion", "education", "communication", "celebration"]
USFM = ("GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM "
        "EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL "
        "1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV").split()
VOCATION = {  # raw lookup -> display label (synonyms merged; ethnicity codes dropped)
    "Agriculture": "Farmer", "Farmer": "Farmer", "Author": "Author", "Beggar": "Beggar",
    "Church_Leader": "Church leader", "ConstructionManufacturing": "Builder or craftsman",
    "Manufacturing": "Builder or craftsman", "EducatorTeacher": "Teacher", "Teacher": "Teacher",
    "TeacherEducator": "Teacher", "Executive": "Official", "Officer": "Official", "OfficerLeader": "Official",
    "Other_Official": "Official", "Governor": "Governor", "Fisherman": "Fisherman", "Food_Services": "Food services",
    "Health_Services": "Healer", "High_Priest": "High priest", "Homemaker": "Homemaker", "Judge": "Judge or lawyer",
    "Judicial": "Judge or lawyer", "Lawyer": "Judge or lawyer", "King": "King", "Queen": "Queen", "Prince": "Prince",
    "Princess": "Princess", "Royalty": "Royal", "LinguistScribe": "Scribe", "Scribe": "Scribe", "Maritime": "Sailor",
    "Merchant": "Merchant", "Messenger": "Messenger", "Military": "Soldier", "MilitaryPolice": "Soldier",
    "SoldierGuard": "Soldier", "Musician": "Musician", "Other_Religious_Leader": "Religious leader", "Priest": "Priest",
    "Prophet": "Prophet", "Prostitute": "Prostitute", "Psalmist": "Psalmist", "Servant": "Servant or slave",
    "ServantSlave": "Servant or slave", "Slave": "Servant or slave", "SlaveServant": "Servant or slave",
    "Shepherd": "Shepherd", "StudentDisciple": "Disciple or student", "StudentLearner": "Disciple or student",
    "Thief": "Thief",
}
STOP = set("""a about above after again against all am an and any are as at be because been before being below between
both but by can could did do does doing down during each few for from further had has have having he her here hers herself
him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other
our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these
they this those through to too under until up very was we were what when where which while who whom why will with would
you your yours yourself yourselves s t ll re ve d m o let said says say tell told also shall may might must us one even
upon unto yet thus therefore because went come came go going like make made get got see saw know knew will
don won can isn aren wasn weren didn doesn haven hasn shouldn wouldn couldn ain ve""".split())


def era_label(key):
    k = key.replace("Chron_", "")
    if k == "PreAbraham":
        return "Before Abraham"
    if k == "Eschatos":
        return "End times"
    if k == "0s_BC":
        return "1st century BC"
    if k == "0s_AD":
        return "1st century AD"
    return k.replace("_", " ")


def fix(text):
    text = re.sub(r"\b(\w+) (t|s|ll|re|ve|d|m)\b", r"\1’\2", text)
    return re.sub(r"\s+", " ", text).strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", type=pathlib.Path, default=GH / "Datasets/en/unified/sourceview.sqlite3")
    ap.add_argument("--meta", type=pathlib.Path, default=GH / "build/metadata")
    ap.add_argument("--stories", type=pathlib.Path,
                    default=pathlib.Path.home() / "Documents/GitHub/SVB-Reader/assets/data/SegmentTitles.json")
    a = ap.parse_args()
    con = sqlite3.connect(f"file:{a.db}?mode=ro", uri=True)
    load = lambda n: (lambda d: d if isinstance(d, list) else list(d.values()))(json.loads((a.meta / n).read_text()))
    actants, spans = load("actants.json"), load("spans.json")
    lookups = json.loads((a.meta / "lookups.json").read_text())

    # books in canonical order
    books = [{"c": r[0], "n": r[1], "t": r[2], "u": USFM[i]} for i, r in enumerate(
        con.execute("select djhref, name, testament from books_editorial order by text_order"))]
    bidx = {b["c"]: i for i, b in enumerate(books)}

    # eras and vocations
    def era_sort(key):
        k = key.replace("Chron_", "")
        if k == "PreAbraham":
            return -99999
        if k == "Eschatos":
            return 99999
        n, side = k.split("s_")
        return -int(n) - 50 if side == "BC" else int(n)
    eras = sorted(({"k": v["key"], "label": era_label(v["key"])} for v in lookups["chronologies"].values()),
                  key=lambda e: era_sort(e["k"]))
    era_idx = {e["k"]: i for i, e in enumerate(eras)}
    vocations = sorted(set(VOCATION.values()))
    voc_idx = {v: i for i, v in enumerate(vocations)}

    # voices
    act = {x["id"]: x for x in actants}
    vid = {x["id"]: i for i, x in enumerate(actants)}
    V = [{"n": x["name"], "g": {"Female": "F", "Male": "M"}.get(x["gender"], "U"), "nat": x["natures"] or ["Other"],
          "voc": sorted({voc_idx[VOCATION[p]] for p in x["professions"] if p in VOCATION}),
          "era": sorted({era_idx[c] for c in x["chronologies"] if c in era_idx}),
          "w": 0, "sp": 0, "heard": 0, "hw": 0, "books": collections.Counter(), "sph": [0] * 7,
          "roles": collections.Counter(), "first": None, "longest": None, "lw": 0, "partners": set()} for x in actants]

    # spans (speeches), sorted canonically
    spans.sort(key=lambda s: s["first_monad"])
    excerpt = {}
    cur = con.execute("select bso_id, surface from words where bso_id is not null order by monad")
    buf = collections.defaultdict(list)
    for bso, surf in cur:
        if len(buf[bso]) < 17:
            buf[bso].append(surf)
    for bso, toks in buf.items():
        excerpt[bso] = fix(" ".join(toks[:16])) + (" …" if len(toks) > 16 else "")
    S, pairs = [], {}
    role_code = {"narrator": 0, "god": 1, "lead": 2, "support": 3}
    for si, s in enumerate(spans):
        spk = [vid[i] for i in s["speaker_actant_ids"] if i in vid]
        aud = [vid[i] for i in s["audience_actant_ids"] if i in vid]
        b = bidx.get(s["book_ref"], 0)
        sph = [0] * 7
        for x in s["spheres"]:
            if x["sphere"] in SPHERES:
                sph[SPHERES.index(x["sphere"])] = x["word_count"]
        S.append([spk[0] if spk else -1, aud, b, s["reference"], s["word_count"], role_code.get(s["role"], 3),
                  excerpt.get(s["id"], ""), s["id"], sph, spk[1:]])
        for v in spk:
            o = V[v]
            o["w"] += s["word_count"]; o["sp"] += 1; o["books"][b] += s["word_count"]; o["roles"][s["role"]] += 1
            o["sph"] = [p + q for p, q in zip(o["sph"], sph)]
            if o["first"] is None:
                o["first"] = si
            if s["word_count"] > o["lw"]:
                o["lw"], o["longest"] = s["word_count"], si
            for t in aud:
                if t == v:
                    continue
                o["partners"].add(t); V[t]["partners"].add(v)
                k = (min(v, t), max(v, t))
                p = pairs.setdefault(k, {"ab": 0, "ba": 0, "wab": 0, "wba": 0, "spans": [], "sph": [0] * 7, "books": set()})
                if v == k[0]:
                    p["ab"] += 1; p["wab"] += s["word_count"]
                else:
                    p["ba"] += 1; p["wba"] += s["word_count"]
                p["spans"].append(si); p["books"].add(b)
                p["sph"] = [x + y for x, y in zip(p["sph"], sph)]
        for t in aud:
            V[t]["heard"] += 1; V[t]["hw"] += s["word_count"]

    # word clouds: per voice from the precomputed aggregate, per pair from the words table
    clouds = collections.defaultdict(list)
    for eid, tok, cnt in con.execute("select entity_id, token, count from aggregate_word_cloud where entity_type='actant' order by entity_id, rank"):
        try:
            i = vid[int(eid)]
        except (KeyError, ValueError):
            continue
        if len(clouds[i]) < 28 and tok.lower() not in STOP and len(tok) > 2:
            clouds[i].append([tok, cnt])
    span_pair = collections.defaultdict(list)
    for k, p in pairs.items():
        if p["wab"] + p["wba"] >= 40:
            for si in p["spans"]:
                span_pair[S[si][7]].append(k)
    pcount = collections.defaultdict(collections.Counter)
    for bso, tok in con.execute("select bso_id, lower(coalesce(token, surface)) from words where bso_id is not null"):
        if bso in span_pair and tok and tok not in STOP and len(tok) > 2 and tok.isalpha():
            for k in span_pair[bso]:
                pcount[k][tok] += 1

    # the 416 sphere passages linked to speeches
    span_index = {s[7]: i for i, s in enumerate(S)}
    devs = []
    for did, sk, title, ref, yt, ls in con.execute(
            "select id, sphere_key, title, scripture_reference, youtube_url, linked_spans_json from sphere_devotions order by id"):
        linked = [span_index[x["id"]] for x in json.loads(ls or "[]") if x.get("id") in span_index]
        devs.append({"id": did, "s": sk, "t": title, "r": ref, "yt": yt or "", "spans": linked})
        for si in linked:
            v = S[si][0]
            if v >= 0:
                V[v].setdefault("dev", []).append(len(devs) - 1)

    # roles, ranks and insights
    for o in V:
        o["r"] = o["roles"].most_common(1)[0][0] if o["roles"] else "listener"
    speakers = sorted((i for i, o in enumerate(V) if o["w"]), key=lambda i: -V[i]["w"])
    rank = {i: r + 1 for r, i in enumerate(speakers)}
    women = [i for i in speakers if V[i]["g"] == "F"]
    wrank = {i: r + 1 for r, i in enumerate(women)}
    pair_list = sorted(pairs.items(), key=lambda kv: -(kv[1]["ab"] + kv[1]["ba"]))
    top_partner = {}
    for (x, y), p in pair_list:
        n = p["ab"] + p["ba"]
        for me, other in ((x, y), (y, x)):
            if me not in top_partner:
                top_partner[me] = (other, n)
    sph_tot = [sum(s[8][j] for s in S) for j in range(7)]
    main_sph = lambda a: max(range(7), key=lambda k: (a[k], -sph_tot[k]))   # ties: the rarer sphere, never list order
    out_voices = []
    for i, o in enumerate(V):
        ins = []
        if i in rank and rank[i] <= 60:
            ins.append(f"#{rank[i]} of {len(speakers)} speakers by words spoken")
        if i in wrank and wrank[i] <= 15:
            ins.append(f"#{wrank[i]} among women who speak in the Bible")
        if i in top_partner:
            other, n = top_partner[i]
            ins.append(f"Speaks most with {V[other]['n']} ({n} speeches between them)")
        if o["w"] >= 60 and sum(o["sph"]):
            j = main_sph(o["sph"])
            pct = round(100 * o["sph"][j] / max(1, o["w"]))
            if pct >= 35:
                ins.append(f"{min(pct, 100)}% of their words touch {SPHERES[j]}")
        if o["heard"] >= 3 and o["heard"] > 2 * max(1, o["sp"]):
            ins.append(f"Spoken to {o['heard']} times, speaks {o['sp']}: more listener than speaker")
        if len(o["books"]) >= 3:
            ins.append(f"Speaks in {len(o['books'])} books")
        out_voices.append({
            "id": actants[i]["id"], "n": o["n"], "r": o["r"], "g": o["g"], "nat": o["nat"], "voc": o["voc"], "era": o["era"],
            "w": o["w"], "sp": o["sp"], "heard": o["heard"], "hw": o["hw"], "pn": len(o["partners"]),
            "books": [[b, n] for b, n in sorted(o["books"].items())], "sph": o["sph"],
            "cloud": clouds.get(i, []), "first": o["first"], "longest": o["longest"], "dev": o.get("dev", []),
            "rank": rank.get(i), "ins": ins[:4]})
    out_pairs = []
    for (x, y), p in pair_list:
        tot = p["wab"] + p["wba"]
        ins = []
        if tot:
            lead, share = (x, p["wab"]) if p["wab"] >= p["wba"] else (y, p["wba"])
            ins.append(f"{V[lead]['n']} does {round(100 * share / tot)}% of the talking")
        if sum(p["sph"]):
            j = main_sph(p["sph"])
            ins.append(f"{SPHERES[j].capitalize()} runs through {min(100, round(100 * p['sph'][j] / max(1, tot)))}% of their words")
        if len(p["books"]) > 1:
            ins.append(f"Their conversation runs across {len(p['books'])} books")
        out_pairs.append({"a": x, "b": y, "ab": p["ab"], "ba": p["ba"], "wab": p["wab"], "wba": p["wba"],
                          "spans": p["spans"], "sph": p["sph"], "books": sorted(p["books"]),
                          "cloud": [[t, c] for t, c in pcount[(x, y)].most_common(16)], "ins": ins})
    # SourceView Together's named stories, for Play mode's story picker
    out_spans = [s[:7] + [s[8]] + ([s[9]] if s[9] else []) for s in S]
    if a.stories.exists():
        st = story_mod.load_stories(a.stories, books)
        span_story, unassigned = story_mod.assign(out_spans, st)
        print(f"stories: {len(st)}, with speeches: {sum(1 for s in st if s['n'])}, unassigned speeches: {unassigned}")
        pl = plan_mod.load_plans(a.stories.parent, st)
        print(f"reading plans: {len(pl or [])}")
        st = story_mod.public(st)
    else:
        print(f"warning: {a.stories} not found; writing no stories")
        st, span_story = [], []
        pl = None
    data = {
        "meta": {"voices": len(V), "speakers": len(speakers), "pairs": len(out_pairs), "speeches": len(S),
                 "words": con.execute("select count(*) from words").fetchone()[0], "source": "SourceView unified database v1.1.0"},
        "books": books, "spheres": SPHERES, "vocations": vocations, "eras": [{"k": e["k"], "label": e["label"]} for e in eras],
        "voices": out_voices, "pairs": out_pairs, "spans": out_spans, "devotions": devs,
        "stories": st, "spanStory": span_story, "plans": pl or [],
    }
    (HERE / "data").mkdir(exist_ok=True)
    (HERE / "data/rel.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print({k: data["meta"][k] for k in ("voices", "speakers", "pairs", "speeches")},
          "devotions linked:", sum(1 for d in devs if d["spans"]),
          f"size {len((HERE / 'data/rel.json').read_bytes()) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
