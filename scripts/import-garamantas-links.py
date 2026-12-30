"""Import the reviewed links to garamantas.lv into src/data/garamantas-links.json.

    python3 scripts/import-garamantas-links.py REVIEW_FOLDER [--manuscripts FILE]

REVIEW_FOLDER is the folder of the review (outside the repository):
  workbook-data.json                           the review table of people (rows of cells)
  smiltene/manuskriptu-saites-papildinatas.json  the manuscript pages of the texts (rows of cells)
--manuscripts names another manuscript file, for example the older smiltene/manuskriptu-saites.json.

Which pairs are published is decided in src/data/garamantas-review.json: "accepted" pairs of a
person of the corpus (personId) and a person of garamantas.lv (garamantasId), and "rejected" ones.
Each pair names the person as the reviewer saw him or her in the corpus (corpusName), because the
IDs of the corpus are numbers, and a pair must not move to another person if they change.
The evidence of a pair that no rule describes is written in the decision itself ("evidence").
The corpus in teikas_json/ is not changed. Every check raises an error that says what is wrong.
"""
import argparse
import json
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
PERSON_URL = "https://garamantas.lv/lv/person/"
FILE_URL = "https://garamantas.lv/lv/file/"
IMAGE_URL = "https://media.garamantas.lv/"

# Columns of a row of the review table (workbook-data.json); the other columns are not used.
PERSON_COLUMNS = {"name": 1, "url": 2, "garamantas_id": 3, "person_id": 4, "doubt": 6,
    "name_form": 7, "birth": 10, "shared_feature": 20, "shared_value": 21, "evidence_source": 23}
# Columns of a row of the manuscript file.
MANUSCRIPT_COLUMNS = {"legend_id": 0, "reference": 1, "file_id": 4, "image_url": 5, "remark": 17}
# The feature that two persons share, as the review table names it.
PSEUDONYM, PLACE_AND_DOCUMENT = "Pseidonīms", "Vieta un dokumenta konteksts"


def read_json(path):
    if not path.is_file():
        raise ValueError(f"File not found: {path}")
    return json.loads(path.read_text(encoding="utf-8"))


def named(row, columns):
    return {name: row[index] if index < len(row) else None for name, index in columns.items()}


def evidence(row, decision):
    """The evidence sentence of a link in three languages."""
    feature, value = row["shared_feature"], row["shared_value"]
    if PSEUDONYM in feature:
        alias = value.split(" | ")[-1].split(";")[0]
        return {"lv": f"Kopīgais pseidonīms: {alias}.", "de": f"Gemeinsames Pseudonym: {alias}.",
            "en": f"Shared pseudonym: {alias}."}
    if feature == PLACE_AND_DOCUMENT:
        # What place and which document is a fact of this pair; the table gives no sentence for it.
        text = decision.get("evidence")
        if not (isinstance(text, dict) and all(text.get(lang) for lang in ("lv", "de", "en"))):
            raise ValueError(f"{decision['personId']} / {decision['garamantasId']}: the feature "
                f"'{feature}' has no rule. Give the evidence (lv, de, en) in garamantas-review.json.")
        return {lang: text[lang] for lang in ("lv", "de", "en")}
    place = value.split(";")[0]
    return {"lv": f"Kopīgā vietas norāde: {place}.", "de": f"Gemeinsame Ortsangabe: {place}.",
        "en": f"Shared place reference: {place}."}


def person_links(rows, decisions):
    pair = lambda item: (item["personId"], item["garamantasId"])
    accepted = {pair(item): item for item in decisions["accepted"]}
    rejected = {pair(item) for item in decisions["rejected"]}
    if len(accepted) != len(decisions["accepted"]):
        raise ValueError("garamantas-review.json: a pair is accepted twice")
    if rejected & accepted.keys():
        raise ValueError(f"garamantas-review.json: accepted and rejected: {sorted(rejected & accepted.keys())}")
    links, seen = {}, set()
    for number, cells in enumerate(rows, start=1):
        row = named(cells, PERSON_COLUMNS)
        key = (row["person_id"], row["garamantas_id"])
        if not row["garamantas_id"] or key not in accepted:
            continue
        if key in seen:
            raise ValueError(f"Review table, row {number}: the pair {key} occurs twice")
        seen.add(key)
        if not (row["shared_feature"] and row["shared_value"] and row["evidence_source"]):
            raise ValueError(f"Review table, row {number}: a shared feature and its source are required for {key}")
        match = (row["name_form"] or "").startswith("Vārda formas sader") \
            and not (row["doubt"] or "").startswith("Nedrošs:")
        links.setdefault(row["person_id"], []).append({"id": row["garamantas_id"], "name": row["name"],
            "url": row["url"], "kind": "match" if match else "possible", "birth": row["birth"],
            "evidence": evidence(row, accepted[key]), "evidenceSource": row["evidence_source"]})
    if seen != accepted.keys():
        raise ValueError(f"Accepted pairs that the review table does not have: {sorted(accepted.keys() - seen)}")
    return links


def manuscript_links(rows):
    links = {}
    for cells in rows:
        row = named(cells, MANUSCRIPT_COLUMNS)
        role = "continuation" if "turpinājums" in (row["remark"] or "").lower() else "start"
        links.setdefault(row["legend_id"], []).append({"url": FILE_URL + str(row["file_id"]),
            "fileId": row["file_id"], "imageUrl": row["image_url"], "reference": row["reference"], "role": role})
    return links


def check_decisions(decisions, people):
    """A pair is only valid for the person whom the reviewer saw. `people` maps an ID to the name."""
    for kind in ("accepted", "rejected"):
        for item in decisions[kind]:
            name = people.get(item["personId"])
            if name is None:
                raise ValueError(f"garamantas-review.json: unknown person {item['personId']}")
            if item.get("corpusName") != name:
                raise ValueError(f"garamantas-review.json: {item['personId']} was reviewed as "
                    f"{item.get('corpusName')!r}, but the corpus now has {name!r}. If the IDs of the "
                    "corpus were numbered again, review the pairs again.")


def check_links(links, legends):
    """What the pages rely on. `legends` is the set of legend IDs of the corpus."""
    seen = set()
    for person, items in links["persons"].items():
        for item in items:
            if (person, item["id"]) in seen:
                raise ValueError(f"{person}: the link {item['id']} is given twice")
            seen.add((person, item["id"]))
            if item["url"] != PERSON_URL + item["id"]:
                raise ValueError(f"{person}: the address {item['url']} is not that of profile {item['id']}")
    for legend, items in links["manuscripts"].items():
        if legend not in legends:
            raise ValueError(f"Manuscript file: legend {legend} is not in the corpus")
        if items[0]["role"] != "start":
            raise ValueError(f"Legend {legend}: the first manuscript page is not a start")
        if len({item["fileId"] for item in items}) != len(items):
            raise ValueError(f"Legend {legend}: a file is given twice")
        for item in items:
            if item["url"] != FILE_URL + str(item["fileId"]) or not str(item["imageUrl"]).startswith(IMAGE_URL):
                raise ValueError(f"Legend {legend}: the addresses of file {item['fileId']} do not match")


def build(review_rows, manuscript_rows, decisions, people, legends):
    check_decisions(decisions, people)
    links = {"reviewedAt": decisions["reviewedAt"], "persons": person_links(review_rows, decisions),
        "manuscripts": manuscript_links(manuscript_rows)}
    check_links(links, legends)
    return links


def main(review, manuscripts=None, project=PROJECT):
    manuscripts = manuscripts or review / "smiltene/manuskriptu-saites-papildinatas.json"
    people = {person["id"]: person["fullName"] for role in ("collectors", "narrators")
        for person in read_json(project / f"teikas_json/{role}.json")}
    legends = {legend["id"] for legend in read_json(project / "teikas_json/legends.json")}
    links = build(read_json(review / "workbook-data.json")["rows"], read_json(manuscripts)["rows"],
        read_json(project / "src/data/garamantas-review.json"), people, legends)
    (project / "src/data/garamantas-links.json").write_bytes(
        (json.dumps(links, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    print(f"Imported {sum(map(len, links['persons'].values()))} person links and "
        f"{len(links['manuscripts'])} manuscript links (manuscripts from {manuscripts.name}).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("review", type=Path, help="the folder of the review")
    parser.add_argument("--manuscripts", type=Path, help="the manuscript file, if not the supplemented one")
    args = parser.parse_args()
    main(args.review, args.manuscripts)
