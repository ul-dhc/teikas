import argparse, hashlib, json, math, os, re, sys, unicodedata
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

REQUIRED = {
    "Legends": ["legend_id", "volume", "chapter_lv", "chapter_de",
        "title_lv", "title_de", "collector_id", "narrator_id", "place_id",
        "original_metadata", "comments", "latitude_original",
        "longitude_original", "google_maps_original", "text_lv", "text_de",
        "notes", "primary_source_raw", "secondary_source_raw"],
    "Collectors": ["collector_id", "full_name", "gender", "legend_count", "notes"],
    "Narrators": ["narrator_id", "full_name", "gender", "legend_count", "notes"],
    "Places": ["place_id", "name", "latitude", "longitude",
        "coordinate_status", "coordinate_variants", "legend_count", "notes"],
    "Sources": ["source_id", "code", "title", "authors", "category",
        "category_original", "year", "publisher", "publication_place", "url",
        "original_label", "include_in_legend_site", "relation_count", "notes"],
    "LegendSources": ["relation_id", "legend_id", "source_id", "role",
        "raw_citation", "mapping_status", "notes"],
}

# Public links, saved pins and the Garamantas links hold these IDs. An ID is
# given once and never used again for someone or something else.
ID_FORMATS = {"collector": r"collector-\d{4}", "narrator": r"narrator-\d{4}",
    "place": r"place-\d{4}", "source": r"source-\d{4}", "legend": r"\d{9}",
    "relationship": r"relation-\d{5}"}
ID_COLUMNS = {"legend_id", "collector_id", "narrator_id", "place_id",
    "source_id", "relation_id", "volume"}
FAR_KM = 30

# Characters that nobody sees but that break a search or a comparison: soft hyphen,
# zero-width space, word joiner and byte order mark.
INVISIBLE = dict.fromkeys(map(ord, "\u00ad\u200b\u2060\ufeff"))
# The texts of the legends keep their no-break spaces, which can be typography ("§ 5").
TEXT_COLUMNS = {"text_lv", "text_de"}

def clean(value, column=None):
    """The text of a cell as it is published: composed (NFC), without invisible characters,
    spaces at the ends, or (outside the legend texts) no-break spaces, which come from a copy
    out of Word. An empty cell and an editorial placeholder mean the same: None."""
    if not isinstance(value, str):
        return value
    value = unicodedata.normalize("NFC", value).translate(INVISIBLE)
    if column not in TEXT_COLUMNS:
        value = value.replace("\u00a0", " ")
    value = value.strip()
    if not value or re.fullmatch(r"<\s*missing\s*>", value, re.I):
        return None
    return value

def identifier(value):
    # Excel stores an ID typed into an unformatted cell as a number.
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return None if value is None else str(value).strip()

def records(sheet, values):
    values = iter(values)
    headers = [str(x).strip() for x in next(values)]
    if headers != REQUIRED[sheet]:
        raise ValueError(f"Unexpected headers in {sheet}: {headers}")
    for number, values_row in enumerate(values, start=2):
        if not any(v is not None and str(v).strip() for v in values_row):
            continue
        record = {k: clean(v, k) for k, v in zip(headers, values_row)}
        for column, value in record.items():
            if value is not None and not isinstance(value, (str, int, float)):
                raise ValueError(f"{sheet} row {number}, column {column}: {value} is a "
                    f"{type(value).__name__}. Store the cell as text.")
            if column in ID_COLUMNS:
                record[column] = identifier(value)
        yield record

def coordinates(lat, lon):
    if (lat is None) != (lon is None):
        raise ValueError("Incomplete coordinate pair")
    if lat is None:
        return None
    lat, lon = float(lat), float(lon)
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError(f"Invalid coordinates: {lat}, {lon}")
    return {"latitude": lat, "longitude": lon}

def unique(records, key, label):
    ids = [r[key] for r in records]
    if any(x is None for x in ids) or len(ids) != len(set(ids)):
        raise ValueError(f"Missing or duplicate {label} IDs")
    for x in ids:
        if not re.fullmatch(ID_FORMATS[label], x):
            raise ValueError(f"Invalid {label} ID: {x!r}")
    return set(ids)

def write(output, datasets):
    # Everything is serialized, and then written beside the old files, before the
    # first old file is replaced. A failure leaves the previous corpus complete.
    texts = {name: json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
        for name, value in datasets.items()}
    output.mkdir(parents=True, exist_ok=True)
    temporary = {name: output / f"{name}.tmp" for name in texts}
    try:
        for name, text in texts.items():
            temporary[name].write_bytes(text.encode("utf-8"))
        for name in texts:
            os.replace(temporary[name], output / name)
    finally:
        for path in temporary.values():
            path.unlink(missing_ok=True)

def load(source):
    # Imported here so that the checks below can be tested without it.
    import openpyxl
    wb = openpyxl.load_workbook(source, read_only=True, data_only=True)
    for sheet in REQUIRED:
        if sheet not in wb.sheetnames:
            raise ValueError(f"Missing sheet: {sheet}")
    return {name: list(records(name, wb[name].iter_rows(values_only=True)))
        for name in REQUIRED}

def convert(raw):
    collector_ids = unique(raw["Collectors"], "collector_id", "collector")
    narrator_ids = unique(raw["Narrators"], "narrator_id", "narrator")
    place_ids = unique(raw["Places"], "place_id", "place")
    source_ids = unique(raw["Sources"], "source_id", "source")
    legend_ids = unique(raw["Legends"], "legend_id", "legend")
    unique(raw["LegendSources"], "relation_id", "relationship")

    legends = []
    for r in raw["Legends"]:
        if r["collector_id"] not in collector_ids:
            raise ValueError(f"Unknown collector: {r['collector_id']}")
        if r["narrator_id"] is not None and r["narrator_id"] not in narrator_ids:
            raise ValueError(f"Unknown narrator: {r['narrator_id']}")
        if r["place_id"] is not None and r["place_id"] not in place_ids:
            raise ValueError(f"Unknown place: {r['place_id']}")
        if r["volume"] != r["legend_id"][:2]:
            raise ValueError(f"Legend {r['legend_id']}: missing or inconsistent volume: {r['volume']}")
        for column in ("chapter_lv", "title_lv"):
            if r[column] is None:
                raise ValueError(f"Legend {r['legend_id']}: missing {column}")
        legends.append({
            "id": r["legend_id"], "volume": r["volume"],
            "chapter": {"lv": r["chapter_lv"], "de": r["chapter_de"]},
            "title": {"lv": r["title_lv"], "de": r["title_de"]},
            "text": {"lv": r["text_lv"], "de": r["text_de"]},
            "collectorId": r["collector_id"], "narratorId": r["narrator_id"],
            "placeId": r["place_id"], "originalMetadata": r["original_metadata"],
            "comments": r["comments"], "notes": r["notes"],
            "originalCoordinates": coordinates(r["latitude_original"], r["longitude_original"]),
            "primarySourceRaw": r["primary_source_raw"],
            "secondarySourceRaw": r["secondary_source_raw"],
        })

    collector_counts = Counter(x["collectorId"] for x in legends)
    narrator_counts = Counter(x["narratorId"] for x in legends if x["narratorId"])
    place_counts = Counter(x["placeId"] for x in legends if x["placeId"])

    people = lambda sheet, prefix, counts: [{
        "id": r[f"{prefix}_id"], "fullName": r["full_name"],
        "gender": r["gender"], "notes": r["notes"],
        "legendCount": counts[r[f"{prefix}_id"]]
    } for r in raw[sheet]]

    places = [{
        "id": r["place_id"], "name": r["name"],
        "coordinates": coordinates(r["latitude"], r["longitude"]),
        "coordinateStatus": r["coordinate_status"],
        "coordinateVariantsRaw": r["coordinate_variants"], "notes": r["notes"],
        "legendCount": place_counts[r["place_id"]]
    } for r in raw["Places"]]

    links = []
    seen_tuples = set()
    for r in raw["LegendSources"]:
        if r["legend_id"] not in legend_ids or r["source_id"] not in source_ids:
            raise ValueError(f"Broken source relationship: {r['relation_id']}")
        signature = (r["legend_id"], r["source_id"], r["role"], r["raw_citation"])
        if signature in seen_tuples:
            raise ValueError(f"Duplicate source relationship: {signature}")
        seen_tuples.add(signature)
        links.append({"id": r["relation_id"], "legendId": r["legend_id"],
            "sourceId": r["source_id"], "role": r["role"],
            "rawCitation": r["raw_citation"], "mappingStatus": r["mapping_status"],
            "notes": r["notes"]})

    source_counts = Counter(x["sourceId"] for x in links)
    sources = [{
        "id": r["source_id"], "code": r["code"], "title": r["title"],
        "authorsRaw": r["authors"], "category": r["category"],
        "categoryOriginal": r["category_original"], "year": r["year"],
        "publisher": r["publisher"], "publicationPlace": r["publication_place"],
        "url": r["url"], "originalLabel": r["original_label"],
        "notes": r["notes"], "relationCount": source_counts[r["source_id"]]
    } for r in raw["Sources"]]

    datasets = {
        "legends.json": legends,
        "collectors.json": people("Collectors", "collector", collector_counts),
        "narrators.json": people("Narrators", "narrator", narrator_counts),
        "places.json": places, "sources.json": sources,
        "legend-sources.json": links,
    }

    return {name: sorted(items, key=lambda x: x["id"]) for name, items in datasets.items()}

def distance(a, b):
    lat1, lat2 = math.radians(a["latitude"]), math.radians(b["latitude"])
    lon = math.radians(b["longitude"] - a["longitude"])
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(lon / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))

def review(datasets):
    """Entries that may be right but need an editor's decision."""
    notes, stray = [], {}
    places = {x["id"]: x for x in datasets["places.json"]}
    for legend in datasets["legends.json"]:
        for language, text in legend["text"].items():
            if text is None:
                notes.append(f"Legend {legend['id']}: no text ({language})")
        own, place = legend["originalCoordinates"], places.get(legend["placeId"])
        if own and not (place and place["coordinates"]):
            notes.append(f"Legend {legend['id']}: has coordinates of its own, but no place with "
                "coordinates, so it is not on the map")
        if own and place and place["coordinates"]:
            km = distance(own, place["coordinates"])
            if km >= FAR_KM:
                stray.setdefault(tuple(own.values()), {}).setdefault(place["id"], legend["id"])
                notes.append(f"Legend {legend['id']}: its coordinates are {km:.0f} km from "
                    f"{place['name']} ({place['id']})")
    # Coordinates that are far from two or more places are a stray value. It can also
    # stand in rows where nothing contradicts it: legends without a place, and places.
    stray = {pair: found for pair, found in stray.items() if len(found) > 1}
    for name, key in (("legends.json", "originalCoordinates"), ("places.json", "coordinates")):
        for item in datasets[name]:
            pair = tuple(item[key].values()) if item[key] else None
            if pair in stray and item.get("placeId") not in stray[pair]:
                notes.append(f"{item['id']}: has the stray coordinates {pair}, also found "
                    f"in legend {min(stray[pair].values())}")
    for place in datasets["places.json"]:
        variants = [{"latitude": float(a), "longitude": float(b)} for a, b in
            re.findall(r"(-?\d+\.\d+), (-?\d+\.\d+)", str(place["coordinateVariantsRaw"] or ""))]
        km = max((distance(a, b) for a in variants for b in variants), default=0)
        if place["coordinateStatus"] == "consistent" and km >= 1:
            notes.append(f"{place['id']} {place['name']}: \"consistent\", but its variants are {km:.0f} km apart")
    return notes

def id_changes(datasets, output):
    """Compare IDs with the published files: (names that moved to another ID, other changes)."""
    moved, notes = [], []
    for name, field in (("collectors.json", "fullName"), ("narrators.json", "fullName"), ("places.json", "name")):
        if not (output / name).is_file():
            continue
        old = {x["id"]: x[field] for x in json.loads((output / name).read_text(encoding="utf-8"))}
        new = {x["id"]: x[field] for x in datasets[name]}
        owners = {value: key for key, value in old.items()}
        for key, value in new.items():
            before = owners.get(value)
            if old.get(key) != value and before is not None and new.get(before) != value:
                moved.append(f"{value}: {before} became {key}")
            elif key in old and old[key] != value:
                notes.append(f"{key}: {old[key]} is now {value}")
        notes += [f"{key} {old[key]}: removed, so links to it no longer work" for key in old if key not in new]
    return moved, notes

def main(source, output, allow_id_changes=False):
    datasets = convert(load(source))
    moved, notes = id_changes(datasets, output)
    if moved and not allow_id_changes:
        raise ValueError("People or places have different IDs than in the published corpus. "
            "Published links would open someone else. Restore the IDs in the workbook, or use "
            "--allow-id-changes if this is intended:\n  " + "\n  ".join(moved))
    notes += [f"ID changed: {x}" for x in moved] + review(datasets)
    manifest = {"schemaVersion": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "sourceFile": source.name,
        "sourceSha256": hashlib.sha256(source.read_bytes()).hexdigest(),
        "recordCounts": {name: len(value) for name, value in datasets.items()}}
    write(output, {**datasets, "dataset-manifest.json": manifest})
    if notes:
        print(f"Written. {len(notes)} entries to review in the workbook:", *notes, sep="\n  ", file=sys.stderr)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--allow-id-changes", action="store_true",
        help="accept people or places that moved to another ID")
    args = parser.parse_args()
    main(args.source, args.output, args.allow_id_changes)
