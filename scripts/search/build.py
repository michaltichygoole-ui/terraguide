"""Rebuild TerraGuide's local place search using only the Python standard library."""

import argparse
import hashlib
import io
import json
import re
import tempfile
import unicodedata
import urllib.request
import zipfile
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

BASE = Path(__file__).resolve().parents[2]
OUT = BASE / "public" / "data" / "v1" / "search"
SOURCE = "https://download.geonames.org/export/dump/"
# The application provides hand-centred alternatives for these GeoNames features.
REPLACEMENTS = {
    "prague": 3067696, "cesky-krumlov": 3077889, "karlstejn": 3073798,
    "rome": 3169070, "paris": 2988507, "barcelona": 3128760, "vienna": 2761369,
    "london": 2643743, "tokyo": 1850147, "new-york": 5128581,
}
# Common local names and Czech exonyms, keyed by stable GeoNames identifiers.
OTHER_NAMES = {
    3068160: ["Plzeň"], 3073803: ["Carlsbad", "Karlsbad"], 3077916: ["Budweis"],
    3078610: ["Brünn"], 3060972: ["Pressburg", "Prešpurk"], 2766824: ["Salcburk"],
    2867714: ["München", "Muenchen", "Mnichov"], 2935022: ["Drážďany"],
    2861650: ["Nürnberg", "Norimberk"], 2879139: ["Lipsko"], 2849483: ["Řezno"],
    2886242: ["Cologne", "Kolín nad Rýnem"], 2852458: ["Postupim"],
    2800866: ["Bruxelles", "Brussel", "Brusel"], 2660646: ["Genève", "Ženeva"],
    2657896: ["Curych"], 2618425: ["København", "Kodaň"], 2267057: ["Lisboa", "Lisabon"],
    3173435: ["Milano", "Milán"], 3176959: ["Firenze", "Florencie"],
    3172394: ["Napoli", "Neapol"], 3165524: ["Torino", "Turín"], 3176219: ["Genova", "Janov"],
    3164603: ["Venezia", "Benátky"], 756135: ["Warszawa", "Varšava"],
    3081368: ["Vratislav", "Breslau"], 3094802: ["Krakov", "Cracow"],
    3099434: ["Gdaňsk", "Danzig"], 3083829: ["Štětín"], 3196359: ["Lublaň"],
    3186886: ["Záhřeb"], 683506: ["București", "Bukurešť"], 792680: ["Београд", "Beograd", "Bělehrad"],
    703448: ["Київ", "Kyjev"], 264371: ["Αθήνα", "Atény"], 524901: ["Москва", "Moskva"],
    360630: ["القاهرة", "Káhira"], 1273294: ["दिल्ली", "Dillí"], 1816670: ["北京", "Peking"],
    1796236: ["上海", "Šanghaj"], 1835848: ["서울", "Soul"], 1853909: ["大阪", "Ósaka"],
    1609350: ["กรุงเทพมหานคร"], 3369157: ["Kaapstad", "Kapské Město"],
}


def valid_label(value):
    return bool(0 < len(value) <= 128 and not re.search(r"[<>\x00-\x1f\x7f]", value))


def read_dump(name, cache, offline):
    """Read exactly one expected member. Never extract paths from a remote ZIP."""
    archive = cache / f"{name}.zip"
    stamp = cache / f"{name}.date"
    url = SOURCE + archive.name
    if not offline:
        with urllib.request.urlopen(url, timeout=30) as response:
            data = response.read(12_000_001)
            date = response.headers.get("Last-Modified")
            if not date:
                raise ValueError(f"No Last-Modified header for {name}")
            date = parsedate_to_datetime(date).astimezone(timezone.utc).isoformat()
    else:
        data = archive.read_bytes()
        date = stamp.read_text().strip() if stamp.is_file() else None
    if len(data) > 12_000_000:
        raise ValueError(f"Oversized archive: {name}")
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        member = z.getinfo(f"{name}.txt")
        if member.file_size > 64_000_000 or member.flag_bits & 1:
            raise ValueError(f"Invalid member: {name}")
        rows = z.read(member).decode("utf-8").splitlines()
    if not offline:
        archive.write_bytes(data)
        stamp.write_text(date or "")
    return rows, {"url": url, "sha256": hashlib.sha256(data).hexdigest(),
                  "source_updated_at": date or None}


def make_record(fields):
    key, label, ascii_name, _, lat, lon, _, _, country = fields[:9]
    x, y = float(lon), float(lat)
    if not (-180 <= x <= 180 and -90 <= y <= 90 and valid_label(label)
            and re.fullmatch("[A-Z]{2}", country)):
        raise ValueError(f"Invalid place: {key}")
    names = OTHER_NAMES.get(int(key), []).copy()
    if ascii_name and ascii_name != unicodedata.normalize("NFKD", label).encode("ascii", "ignore").decode():
        if valid_label(ascii_name):
            names.append(ascii_name)
    if key == "3068160":
        label, names = names[0], [label]
    return [label, country, x, y, *dict.fromkeys(names)]


def build(cache, offline):
    regions = json.loads((BASE / "scripts/build_data/areas.json").read_text(encoding="utf-8"))
    skipped = {REPLACEMENTS.get(area["id"]) for area in regions}
    places = {}
    sources = []
    for name in ("cities15000", "CZ"):
        lines, source = read_dump(name, cache, offline)
        sources.append(source)
        for line in lines:
            fields = line.split("\t")
            if len(fields) != 19:
                raise ValueError(f"Unexpected GeoNames schema in {name}")
            key = int(fields[0])
            if fields[6] != "P" or fields[7] in ("PPLH", "PPLQ", "PPLW") or key in skipped:
                continue
            places[key] = (int(fields[14]), make_record(fields))
    records = [place for _, place in sorted(places.values(), key=lambda p: (-p[0], p[1]))]
    if not (40_000 <= len(records) <= 80_000):
        raise ValueError("Check upstream coverage before replacing this index")
    raw = json.dumps(records, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    sha = hashlib.sha256(raw).hexdigest()
    metadata = {
        "schema_version": "1.0", "dataset_version": sha[:16], "region_id": "world",
        "bounding_box": [min(row[2] for row in records), min(row[3] for row in records),
                         max(row[2] for row in records), max(row[3] for row in records)],
        "source": "GeoNames", "source_files": sources, "license": "CC-BY-4.0",
        "attribution": "GeoNames (geonames.org), CC BY 4.0, filtered and adapted by TerraGuide",
        "source_updated_at": min((s["source_updated_at"] for s in sources), default=None)
                             if all(s["source_updated_at"] for s in sources) else None,
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "published_at": None,
        "feature_count": len(records), "czech_count": sum(row[1] == "CZ" for row in records),
        "country_count": len({row[1] for row in records}),
        "file_size": len(raw), "checksum": sha, "coverage_status": "partial",
        "minzoom": 0, "maxzoom": 24, "path": "search/places.json",
    }
    OUT.mkdir(parents=True, exist_ok=True)
    previous = OUT / "metadata.json"
    if previous.exists():
        old = json.loads(previous.read_bytes())
        if not offline:
            dates = {s["url"]: s.get("source_updated_at") for s in old.get("source_files", [])}
            for item in sources:
                previous_date = dates.get(item["url"])
                if previous_date and item["source_updated_at"] < previous_date:
                    raise ValueError("Older GeoNames archive. Keeping current search files.")
        if old.get("checksum") == sha and old.get("source_files") == sources:
            metadata["generated_at"] = old["generated_at"]
    for name, contents in (("places.json", raw), ("metadata.json", (json.dumps(metadata, indent=2) + "\n").encode())):
        dest = OUT / name
        if not dest.exists() or dest.read_bytes() != contents:
            with tempfile.NamedTemporaryFile(dir=OUT, delete=False) as tmp:
                tmp.write(contents)
            Path(tmp.name).replace(dest)
    print(f"{len(records):,} places, {len(raw):,} bytes, SHA256 {sha}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, help="directory for GeoNames .zip and .date files")
    parser.add_argument("--offline", action="store_true", help="use only existing cached archives")
    opts = parser.parse_args()
    if opts.offline and not opts.cache:
        parser.error("--offline requires --cache")
    if opts.cache:
        opts.cache.mkdir(exist_ok=True, parents=True)
        build(opts.cache, opts.offline)
    else:
        with tempfile.TemporaryDirectory() as temp:
            build(Path(temp), False)
