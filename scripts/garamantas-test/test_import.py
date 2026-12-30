"""Checks of scripts/import-garamantas-links.py. They need neither the review folder nor a package.

    python3 scripts/garamantas-test/test_import.py
"""

import importlib.util
import json
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("garamantas", PROJECT / "scripts/import-garamantas-links.py")
garamantas = importlib.util.module_from_spec(spec)
spec.loader.exec_module(garamantas)

read = lambda path: json.loads((PROJECT / path).read_text(encoding="utf-8"))
DECISIONS = read("src/data/garamantas-review.json")
LINKS = read("src/data/garamantas-links.json")
PEOPLE = {p["id"]: p["fullName"] for role in ("collectors", "narrators") for p in read(f"teikas_json/{role}.json")}
LEGENDS = {legend["id"] for legend in read("teikas_json/legends.json")}


def review_rows(links):
    """Rows of the review table that give exactly these links (the other cells are empty)."""
    rows = []
    for person, items in links["persons"].items():
        for item in items:
            row = [None] * 24
            columns = garamantas.PERSON_COLUMNS
            row[columns["name"]], row[columns["url"]] = item["name"], item["url"]
            row[columns["garamantas_id"]], row[columns["person_id"]] = item["id"], person
            row[columns["doubt"]] = "" if item["kind"] == "match" else "Nedrošs: vārds"
            row[columns["name_form"]] = "Vārda formas sader" if item["kind"] == "match" else "Cits"
            row[columns["birth"]] = item["birth"]
            row[columns["evidence_source"]] = item["evidenceSource"]
            lv = item["evidence"]["lv"]
            if lv.startswith("Kopīgais pseidonīms: "):
                feature, value = "Pseidonīms", "Cits | " + lv[len("Kopīgais pseidonīms: "):-1] + "; piezīme"
            elif lv.startswith("Kopīgā vietas norāde: "):
                feature, value = "Vietas norāde", lv[len("Kopīgā vietas norāde: "):-1] + "; otra vieta"
            else:
                feature, value = garamantas.PLACE_AND_DOCUMENT, "Plāņu pagasts"
            row[columns["shared_feature"]], row[columns["shared_value"]] = feature, value
            rows.append(row)
    return rows


def manuscript_rows(links):
    rows = []
    for legend, items in links["manuscripts"].items():
        for item in items:
            row = [None] * 18
            row[0], row[1], row[4], row[5] = legend, item["reference"], item["fileId"], item["imageUrl"]
            row[17] = "Turpinājums" if item["role"] == "continuation" else ""
            rows.append(row)
    return rows


class ImportChecks(unittest.TestCase):
    def build(self, links=LINKS, decisions=DECISIONS, **changes):
        rows = changes.get("rows", review_rows(links))
        return garamantas.build(rows, changes.get("manuscripts", manuscript_rows(links)), decisions, PEOPLE, LEGENDS)

    def test_the_published_file_is_what_the_import_makes_of_the_review(self):
        self.assertEqual(LINKS, self.build())

    def test_the_decisions_and_the_published_links_say_the_same(self):
        published = {(person, item["id"]) for person, items in LINKS["persons"].items() for item in items}
        self.assertEqual({(d["personId"], d["garamantasId"]) for d in DECISIONS["accepted"]}, published)
        rejected = {(d["personId"], d["garamantasId"]) for d in DECISIONS["rejected"]}
        self.assertTrue(rejected and not rejected & published)
        self.assertEqual(DECISIONS["reviewedAt"], LINKS["reviewedAt"])

    def test_a_pair_belongs_to_the_person_who_was_reviewed(self):
        garamantas.check_decisions(DECISIONS, PEOPLE)
        renumbered = {**PEOPLE, "collector-0002": PEOPLE["collector-0003"], "collector-0003": PEOPLE["collector-0002"]}
        with self.assertRaisesRegex(ValueError, "collector-0002 was reviewed as .*Abuls.* the corpus now has"):
            garamantas.check_decisions(DECISIONS, renumbered)
        missing = deepcopy(DECISIONS)
        del missing["rejected"][0]["corpusName"]
        with self.assertRaisesRegex(ValueError, "was reviewed as None"):
            garamantas.check_decisions(missing, PEOPLE)
        with self.assertRaisesRegex(ValueError, "unknown person"):
            garamantas.check_decisions(DECISIONS, {k: v for k, v in PEOPLE.items() if k != "collector-0002"})

    def test_a_row_twice_or_a_pair_missing_is_an_error(self):
        rows = review_rows(LINKS)
        with self.assertRaisesRegex(ValueError, "occurs twice"):
            self.build(rows=rows + [rows[0]])
        with self.assertRaisesRegex(ValueError, "does not have"):
            self.build(rows=rows[1:])
        with self.assertRaisesRegex(ValueError, "shared feature and its source are required"):
            broken = deepcopy(rows)
            broken[0][garamantas.PERSON_COLUMNS["evidence_source"]] = None
            self.build(rows=broken)

    def test_a_feature_without_a_rule_needs_its_own_evidence(self):
        decisions = deepcopy(DECISIONS)
        for item in decisions["accepted"]:
            item.pop("evidence", None)
        with self.assertRaisesRegex(ValueError, "no rule. Give the evidence"):
            self.build(decisions=decisions)

    def test_the_manuscript_pages_are_checked_against_the_corpus(self):
        rows = manuscript_rows(LINKS)
        first = next(row for row in rows if row[17] == "")
        for change, message in (
            (lambda r: r.__setitem__(0, "999999999"), "is not in the corpus"),
            (lambda r: r.__setitem__(17, "Turpinājums"), "is not a start"),
            (lambda r: r.__setitem__(5, "https://example.org/a.jpg"), "do not match"),
        ):
            with self.subTest(message=message):
                broken = deepcopy(rows)
                change(broken[rows.index(first)])
                with self.assertRaisesRegex(ValueError, message):
                    self.build(manuscripts=broken)
        with self.assertRaisesRegex(ValueError, "given twice"):
            self.build(manuscripts=rows + [deepcopy(first)])

    def test_the_files_are_read_and_written_as_utf8_and_a_missing_file_is_named(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "review").mkdir()
            with self.assertRaisesRegex(ValueError, "File not found: .*workbook-data.json"):
                garamantas.main(root / "review", project=PROJECT)
            (root / "review/workbook-data.json").write_bytes(
                json.dumps({"rows": review_rows(LINKS)}, ensure_ascii=False).encode("utf-8"))
            with self.assertRaisesRegex(ValueError, "File not found: .*manuskriptu-saites-papildinatas.json"):
                garamantas.main(root / "review", project=PROJECT)


if __name__ == "__main__":
    unittest.main()
