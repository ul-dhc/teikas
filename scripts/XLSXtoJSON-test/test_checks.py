"""Checks of the converter that need neither openpyxl nor the workbook.

Run them alone with: python3 scripts/XLSXtoJSON-test/test_checks.py
"""

import importlib.util
import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent.parent
CORPUS = SCRIPTS.parent / "teikas_json"
spec = importlib.util.spec_from_file_location("xlsx_to_json", SCRIPTS / "XLSXtoJSON.py")
converter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(converter)

LEGEND = {"legend_id": "130101001", "volume": "13", "chapter_lv": "Nodaļa", "title_lv": "Virsraksts",
    "collector_id": "collector-0001", "place_id": "place-0001", "latitude_original": 56.95,
    "longitude_original": 24.10, "text_lv": "Teksts", "text_de": "Text"}


def cleaned(value, in_text=False):
    """Published data as the converter publishes it now: the files in teikas_json/ were written
    before the converter cleaned the cells."""
    if isinstance(value, dict):
        return {key: cleaned(item, in_text or key == "text") for key, item in value.items()}
    if isinstance(value, list):
        return [cleaned(item, in_text) for item in value]
    return converter.clean(value, "text_lv" if in_text else None)


def sheets(**changes):
    """One valid row in every sheet, with changes such as Legends=[{...}, {...}]."""
    base = {"Legends": [LEGEND],
        "Collectors": [{"collector_id": "collector-0001", "full_name": "Kolektors"}],
        "Narrators": [{"narrator_id": "narrator-0001", "full_name": "Teicēja"}],
        "Places": [{"place_id": "place-0001", "name": "Rīga", "latitude": 56.95, "longitude": 24.10,
            "coordinate_status": "consistent", "coordinate_variants": "56.950000, 24.100000 (1)"}],
        "Sources": [{"source_id": "source-0001"}],
        "LegendSources": [{"relation_id": "relation-00001", "legend_id": "130101001", "source_id": "source-0001"}]}
    return {name: list(converter.records(name, [headers, *([row.get(x) for x in headers] for row in {**base, **changes}[name])]))
        for name, headers in converter.REQUIRED.items()}


def convert(**changes):
    return converter.convert(sheets(**changes))


class Checks(unittest.TestCase):
    def test_the_published_corpus_is_reproduced_exactly(self):
        data = {path.name: json.loads(path.read_text(encoding="utf-8")) for path in CORPUS.glob("*.json")}
        pair = lambda x: x.values() if x else (None, None)
        rows = {
            "Legends": [[x["id"], x["volume"], x["chapter"]["lv"], x["chapter"]["de"], x["title"]["lv"], x["title"]["de"],
                x["collectorId"], x["narratorId"], x["placeId"], x["originalMetadata"], x["comments"], *pair(x["originalCoordinates"]),
                None, x["text"]["lv"], x["text"]["de"], x["notes"], x["primarySourceRaw"], x["secondarySourceRaw"]] for x in data["legends.json"]],
            "Collectors": [[x["id"], x["fullName"], x["gender"], None, x["notes"]] for x in data["collectors.json"]],
            "Narrators": [[x["id"], x["fullName"], x["gender"], None, x["notes"]] for x in data["narrators.json"]],
            "Places": [[x["id"], x["name"], *pair(x["coordinates"]), x["coordinateStatus"], x["coordinateVariantsRaw"], None, x["notes"]] for x in data["places.json"]],
            "Sources": [[x["id"], x["code"], x["title"], x["authorsRaw"], x["category"], x["categoryOriginal"], x["year"], x["publisher"],
                x["publicationPlace"], x["url"], x["originalLabel"], None, None, x["notes"]] for x in data["sources.json"]],
            "LegendSources": [[x["id"], x["legendId"], x["sourceId"], x["role"], x["rawCitation"], x["mappingStatus"], x["notes"]] for x in data["legend-sources.json"]],
        }
        result = converter.convert({name: list(converter.records(name, [converter.REQUIRED[name], *rows[name]])) for name in rows})
        for name, items in result.items():
            self.assertEqual(json.dumps(cleaned(data[name]), ensure_ascii=False), json.dumps(items, ensure_ascii=False), name)
        self.assertEqual(converter.id_changes(result, CORPUS), ([], []))

    def test_a_date_cell_is_reported_with_its_position(self):
        with self.assertRaisesRegex(ValueError, "Sources row 2, column year: .*datetime"):
            convert(Sources=[{"source_id": "source-0001", "year": datetime(1926, 5, 1)}])

    def test_ids_are_normalised_before_they_are_checked(self):
        for value in (130101001, 130101001.0, " 130101001 "):
            result = convert(Legends=[{**LEGEND, "legend_id": value, "volume": 13}])
            self.assertEqual(("130101001", "13"), (result["legends.json"][0]["id"], result["legends.json"][0]["volume"]))
            self.assertEqual("130101001", result["legend-sources.json"][0]["legendId"])
        with self.assertRaisesRegex(ValueError, "Missing or duplicate legend IDs"):
            convert(Legends=[LEGEND, {**LEGEND, "legend_id": 130101001}])
        for value in ("13010100", "1301010011", "13010100x"):
            with self.assertRaisesRegex(ValueError, "Invalid legend ID"):
                convert(Legends=[{**LEGEND, "legend_id": value}])

    def test_volume_chapter_and_title_are_required(self):
        for change, message in (({"volume": None}, "volume: None"), ({"volume": "14"}, "volume: 14"),
                ({"chapter_lv": None}, "missing chapter_lv"), ({"title_lv": "<Missing>"}, "missing title_lv")):
            with self.assertRaisesRegex(ValueError, f"Legend 130101001: .*{message}"):
                convert(Legends=[{**LEGEND, **change}])

    def test_cells_are_published_composed_trimmed_and_without_invisible_characters(self):
        # Soft hyphen (as in 'Fel\u00addera'), no-break space, a letter and its accent as two characters, spaces at the ends.
        legend = {**LEGEND, "text_de": " Fel\u00adder\u200b und\u00a0Wald \n", "text_lv": "Ba\u0304rs\u00a0\u00a7\u00a05",
            "original_metadata": "Etn.\u00a0II,\u00a01892 ", "comments": "\u00ad", "notes": "  "}
        published = convert(Legends=[legend])["legends.json"][0]
        self.assertEqual("Felder und\u00a0Wald", published["text"]["de"])  # No search can miss 'Felder'. The tale keeps its spacing.
        self.assertEqual("B\u0101rs\u00a0\u00a7\u00a05", published["text"]["lv"])  # 'ā' is one character again.
        self.assertEqual("Etn. II, 1892", published["originalMetadata"])
        self.assertIsNone(published["comments"])  # Nothing but an invisible character is an empty cell.
        self.assertIsNone(published["notes"])
        raw = convert(LegendSources=[{"relation_id": "relation-00001", "legend_id": "130101001", "source_id": "source-0001",
            "raw_citation": "LP, VII, 5. "}])["legend-sources.json"][0]["rawCitation"]
        self.assertEqual("LP, VII, 5.", raw)

    def test_a_placeholder_becomes_an_empty_value_and_is_reported(self):
        result = convert(Legends=[{**LEGEND, "text_lv": "<Missing>", "original_metadata": "<missing>"}])
        self.assertIsNone(result["legends.json"][0]["text"]["lv"])
        self.assertIsNone(result["legends.json"][0]["originalMetadata"])
        self.assertEqual(["Legend 130101001: no text (lv)"], converter.review(result))

    def test_doubtful_coordinates_are_listed(self):
        self.assertEqual([], converter.review(convert()))
        far = {"latitude_original": 57.390975, "longitude_original": 23.793624}
        notes = converter.review(convert(
            Legends=[{**LEGEND, **far}, {**LEGEND, **far, "legend_id": "130101002", "place_id": "place-0002"},
                {**LEGEND, **far, "legend_id": "130101003", "place_id": None}],
            Places=[{"place_id": "place-0001", "name": "Rīga", "latitude": 56.95, "longitude": 24.10,
                "coordinate_status": "consistent", "coordinate_variants": "56.950000, 24.100000 (1); 57.390975, 23.793624 (1)"},
                {"place_id": "place-0002", "name": "Rauna", "latitude": 57.33, "longitude": 25.61}]))
        self.assertEqual(5, len(notes), notes)
        self.assertRegex(notes[0], "Legend 130101001: .* 52 km from Rīga")
        self.assertRegex(notes[1], "Legend 130101002: .* 109 km from Rauna")
        self.assertRegex(notes[2], "Legend 130101003: has coordinates of its own, but no place with coordinates")
        self.assertRegex(notes[3], "130101003: has the stray coordinates")
        self.assertRegex(notes[4], "place-0001 Rīga: .*52 km apart")
        # One distant legend may simply lie in another place with the same name.
        notes = converter.review(convert(Legends=[{**LEGEND, **far}, {**LEGEND, **far, "legend_id": "130101003", "place_id": None}]))
        self.assertEqual(2, len(notes), notes)
        self.assertRegex(notes[1], "Legend 130101003: has coordinates of its own, but no place")
        # The place has no coordinates of its own: the legend's coordinates do not put it on the map.
        notes = converter.review(convert(Places=[{"place_id": "place-0001", "name": "Rīga"}], Legends=[{**LEGEND, **far}]))
        self.assertEqual(["Legend 130101001: has coordinates of its own, but no place with coordinates, so it is not on the map"], notes)

    def test_renumbered_people_are_rejected_and_renamed_ones_reported(self):
        def corpus(*names):
            return convert(Collectors=[{"collector_id": f"collector-{i:04}", "full_name": name} for i, name in enumerate(names, 1)])
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder)
            self.assertEqual(([], []), converter.id_changes(corpus("A", "C"), output))
            converter.write(output, corpus("A", "C"))
            self.assertEqual(([], []), converter.id_changes(corpus("A", "C", "D"), output))
            moved, _ = converter.id_changes(corpus("A", "B", "C"), output)
            self.assertEqual(["C: collector-0002 became collector-0003"], moved)
            self.assertEqual(([], ["collector-0002: C is now Č"]), converter.id_changes(corpus("A", "Č"), output))
            self.assertRegex(converter.id_changes(corpus("A"), output)[1][0], "collector-0002 C: removed")

    def test_a_failed_run_leaves_the_published_files_alone(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder)
            converter.write(output, convert())
            before = {path.name: path.read_bytes() for path in output.iterdir()}
            broken = convert(Legends=[{**LEGEND, "title_lv": "Cits"}])
            broken["legend-sources.json"][0]["notes"] = datetime(1926, 5, 1)
            with self.assertRaises(TypeError):
                converter.write(output, broken)
            self.assertEqual(before, {path.name: path.read_bytes() for path in output.iterdir()})


if __name__ == "__main__":
    unittest.main()
