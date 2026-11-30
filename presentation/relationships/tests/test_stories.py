"""Tests for tools/stories.py: story bounds and speech-to-story assignment.

    python3 -m unittest discover -s tests -p 'test_*.py'
"""
import json
import pathlib
import sys
import unittest

HERE = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE / "tools"))
import stories  # noqa: E402

BOOKS = [{"c": "1Sa"}, {"c": "2Sa"}]
REAL = pathlib.Path.home() / "Documents/GitHub/SVB-Reader/assets/data/SegmentTitles.json"


def seg(sid, books, ref, title="t"):
    return {"Segment": sid, "book": books, "ref": ref, "title": title}


def span(book, ref):
    return [0, [1], book, ref, 10, 2, ""]


def load(segments, books=BOOKS):
    return stories.stories_from_segments({s["Segment"]: s for s in segments}, books)


class ParseRef(unittest.TestCase):
    def test_parse_simple(self):
        self.assertEqual(stories.parse_ref("1:1-2:25"), (1, 1, "", 2, 25, ""))

    def test_parse_same_chapter(self):
        self.assertEqual(stories.parse_ref("41:1-57"), (41, 1, "", 41, 57, ""))

    def test_parse_half_verse(self):
        self.assertEqual(stories.parse_ref("4:1b-8:22"), (4, 1, "b", 8, 22, ""))
        self.assertEqual(stories.parse_ref("16:15-19:8a")[5], "a")


class Assign(unittest.TestCase):
    def test_split_verse_goes_to_earlier_story(self):
        st = load([seg("S102", ["2Sa"], "16:15-19:8a"), seg("S103", ["2Sa"], "19:8b-21:14")])
        got, unassigned = stories.assign([span(1, "19:8"), span(1, "19:9"), span(1, "19:8-10")], st)
        self.assertEqual(got, [0, 1, 0])
        self.assertEqual(unassigned, 0)

    def test_cross_book(self):
        st = load([seg("S096", ["1Sa", "2Sa"], "31:1-2:7")])
        self.assertEqual((st[0]["b"], st[0]["b2"]), (0, 1))
        got, unassigned = stories.assign([span(0, "31:4"), span(1, "1:5"), span(1, "2:8")], st)
        self.assertEqual(got, [0, 0, -1])
        self.assertEqual(unassigned, 1)

    def test_intros_dropped(self):
        st = load([{"Segment": "I001", "title": "Intro", "book": ["1Sa"]}, seg("S001", ["1Sa"], "1:1-2:3")])
        self.assertEqual([s["id"] for s in st], ["S001"])

    def test_counts_speeches_per_story(self):
        st = load([seg("S001", ["1Sa"], "1:1-2:3"), seg("S002", ["1Sa"], "2:4-3:1")])
        stories.assign([span(0, "1:2"), span(0, "1:9"), span(0, "2:9")], st)
        self.assertEqual([s["n"] for s in st], [2, 1])


@unittest.skipUnless(REAL.exists(), "SVB-Reader SegmentTitles.json not found")
class RealFile(unittest.TestCase):
    def test_real_file(self):
        rel = json.loads((HERE / "data/rel.json").read_text())
        st = stories.load_stories(REAL, rel["books"])
        self.assertEqual(len(st), 365)
        self.assertTrue(all(s["id"].startswith("S") for s in st))
        _, unassigned = stories.assign(rel["spans"], st)
        self.assertLessEqual(unassigned, 95)


if __name__ == "__main__":
    unittest.main()
