"""Approved OSM mirrors and expected regional input files."""
from pathlib import Path
import json

from scripts.build_data.tiles import area_bounds

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "public" / "mobility"
AREAS = {a["id"]: area_bounds(a)[1] for a in json.loads(
    (ROOT / "scripts/build_data/areas.json").read_text(encoding="utf-8"))}
INPUTS = {
    "prague": ["stredocesky"], "karlstejn": ["stredocesky"],
    "rome": ["Roma"], "sal": ["cape-verde"], "santa-maria": ["cape-verde"],
    "cesky-krumlov": ["jihocesky"], "krkonose": ["kralovehradecky", "liberecky"],
    "barcelona": ["Barcelona"], "vienna": ["Wien"], "tokyo": ["Tokyo"],
    "new-york": ["NewYork"], "london": ["London"], "paris": ["Paris"],
}


def source(slug):
    if slug == "Roma":
        return "https://osmit-estratti.wmcloud.org/output/pbf/province/058_Roma_Capitale.osm.pbf"
    if slug == "cape-verde":
        return "https://download.geofabrik.de/africa/cape-verde/cape-verde-latest.osm.pbf"
    if slug[0].isupper():
        return f"https://download.bbbike.org/osm/bbbike/{slug}/{slug}.osm.pbf"
    return f"https://download.geofabrik.de/europe/czech-republic/{slug}/{slug}-latest.osm.pbf"
