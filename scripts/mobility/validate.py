"""Verify the offline mobility index and both datasets per region without network access."""
from collections import Counter
from datetime import date, datetime
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

from .build import VERSION
from .features import TAGS, PRIVATE, metres
from .sources import INPUTS, PUBLIC, AREAS, source

KINDS = set.union(*TAGS.values()) | {"guidepost", "stop"}


def require(ok, label):
    if not ok:
        raise ValueError(f"Invalid mobility data: {label}")


def check_graph(graph, info):
    nodes, edges = graph["nodes"], graph["edges"]
    require(len(nodes) == info["nodes"] and len(edges) == info["edges"] and edges, "counts")
    w, s, e, n = info["bounding_box"]
    for x, y in nodes:
        require(w <= x <= e and s <= y <= n, "node outside region")
    previous = None
    for edge in edges:
        i, j, length, flags = edge
        require(type(i) is int and type(j) is int and 0 <= i < len(nodes)
                and 0 <= j < len(nodes) and i != j, "bad node ref")
        require(type(flags) is int and 0 <= flags <= 7 and (flags & 1 or i < j), "flags or direction")
        require(0 < length < 5000 and abs(metres(nodes[i], nodes[j]) - length) <= .01, "edge length")
        require(previous is None or previous < edge, "duplicate or unsorted edges")
        previous = edge


def check_services(data, info):
    items = data["services"]
    w, s, e, n = info["bounding_box"]
    require(len(items) == info["services"] and items, "service count")
    require(Counter(row["kind"] for row in items) == info["counts"], "category counts")
    ids = set()
    for item in items:
        key, kind, tags = item["id"], item["kind"], item["tags"]
        require(key not in ids and re.fullmatch(r"[nw]\d+(?:water|wc)?", key), "service ID")
        ids.add(key)
        require(kind in KINDS and w <= item["lon"] <= e and s <= item["lat"] <= n, "kind or coordinates")
        require(all(isinstance(v, str) for v in tags.values()) and tags.get("access") not in PRIVATE, "tags")
        if kind == "toilets":
            require(tags.get("toilets:access") not in PRIVATE, "restricted toilet")
            require(tags.get("amenity") == "toilets" or tags.get("toilets") == "yes", "toilet source")
            if tags.get("amenity") != "toilets":
                require(not tags.keys() & {"fee", "charge", "wheelchair", "opening_hours"}, "host attributes")


def validate(root=PUBLIC):
    path = root / "index.json"
    index = json.loads(path.read_bytes())
    require(set(index) == set(INPUTS), "missing or unknown regions")
    expected = {"index.json"}
    size = path.stat().st_size
    for region, info in index.items():
        require(info["schema_version"] == VERSION and info["license"] == "ODbL 1.0", "version or license")
        require(info["bounding_box"] == AREAS[region] and info["coverage"] == "partial", "area metadata")
        require(datetime.fromisoformat(info["generated_at"]).tzinfo, "build timezone")
        require([src["url"] for src in info["sources"]] == [source(s) for s in INPUTS[region]], "source URLs")
        require(all(re.fullmatch(r"[a-f0-9]{64}", s["sha256"]) for s in info["sources"]), "source SHA")
        require(date.fromisoformat(info["date"]) ==
                min(datetime.fromisoformat(s["timestamp"]).date() for s in info["sources"]), "data date")
        for key, name, check in [
            ("services", f"{region}.json", check_services),
            ("graph", f"{region}.graph.json", check_graph),
        ]:
            expected.add(name)
            item = info["files"][key]
            file = root / name
            require(item["path"] == name and not file.is_symlink() and file.is_file(), name)
            require(file.stat().st_size == item["bytes"] <= 25_000_000, name)
            blob = file.read_bytes()
            size += len(blob)
            require(sha256(blob).hexdigest() == item["sha256"], name)
            data = json.loads(blob)
            require(data["date"] == info["date"], "data date")
            check(data, info)
    require(expected == {p.name for p in root.iterdir()} and size <= 180_000_000, "inventory or size budget")
    print(f"Verified {len(index)} mobility packs, {size} bytes")


if __name__ == "__main__":
    validate(Path(sys.argv[1]) if len(sys.argv) > 1 else PUBLIC)
