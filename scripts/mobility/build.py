"""Build regional OSM service and pedestrian network packs in a staging directory."""
import argparse
from collections import Counter
from datetime import datetime, timezone, date
from hashlib import file_digest, sha256
import json
from pathlib import Path
import subprocess
from shutil import copyfile
from tempfile import TemporaryDirectory

from .features import KEYS, allows, limited, walk_flags, service_records, metres, center
from .sources import INPUTS, AREAS, source

VERSION = "1.0"


def encode(value):
    return (json.dumps(value, separators=(",", ":"), ensure_ascii=False, allow_nan=False) + "\n").encode()


def read_clip(path, services, ways, blocked, rough):
    import osmium
    processor = osmium.FileProcessor(path, osmium.osm.NODE | osmium.osm.WAY)
    processor.with_locations().with_filter(osmium.filter.KeyFilter(*sorted(KEYS)))
    for feature in processor:
        tags = dict(feature.tags)
        if feature.is_node():
            if not allows(tags):
                blocked.add(feature.id)
            if limited(tags):
                rough.add(feature.id)
            key = "n" + str(feature.id)
            loc = feature.location
            pos = (loc.lon, loc.lat)
        else:
            refs = [(n.ref, (n.lon, n.lat)) if n.location.valid() else None for n in feature.nodes]
            flags = walk_flags(tags)
            if flags is not None:
                ways[feature.id] = (refs, flags)
            if any(not entry for entry in refs) or not refs:
                # A partially clipped way may have its actual amenity outside the region.
                continue
            key = "w" + str(feature.id)
            pos = center([p for _, p in refs])
        for record in service_records(key, pos, tags):
            services[record["id"]] = record


def graph(ways, blocked, rough):
    ids, nodes, edges = {}, [], set()

    def index(ref, point):
        if ref not in ids:
            ids[ref] = len(nodes)
            nodes.append(point)
        return ids[ref]

    for refs, (flags, reverse) in ways.values():
        for a, b in zip(refs, refs[1:]):
            if not a or not b or a[0] in blocked or b[0] in blocked or a[0] == b[0]:
                continue
            length = metres(a[1], b[1])
            if not 0 < length < 5000:
                continue
            i, j = index(*a), index(*b)
            if reverse or (not flags & 1 and j < i):
                i, j = j, i
            edge_flags = flags | (4 if a[0] in rough or b[0] in rough else 0)
            edges.add((i, j, length, edge_flags))
    return nodes, sorted(edges)


def metadata(path, slug):
    import osmium
    header = osmium.FileProcessor(path).header
    stamp = header.get("osmosis_replication_timestamp") or header.get("timestamp")
    basis = "OSM replication"
    if not stamp and slug == "Roma":
        stamp = subprocess.check_output(["osmium", "fileinfo", "-e", "-g", "data.timestamp.last",
                                         "--no-progress", str(path)], text=True).strip()
        basis = "Newest OSM object edit (replication date unavailable)"
    if not stamp:
        raise ValueError(f"{path} lacks a source timestamp")
    date.fromisoformat(stamp[:10])
    with path.open("rb") as stream:
        return dict(url=source(slug), timestamp=stamp, basis=basis, sha256=file_digest(stream, "sha256").hexdigest())


def make_region(region, clips, sources, output):
    services, ways, blocked, rough = {}, {}, set(), set()
    for path in clips:
        read_clip(path, services, ways, blocked, rough)
    nodes, edges = graph(ways, blocked, rough)
    if not services or not edges:
        raise ValueError(f"No data for {region}")
    stamp = min(s["timestamp"][:10] for s in sources)
    records = sorted(services.values(), key=lambda s: s["id"])
    files = {}
    for key, name, data in [
        ("services", f"{region}.json", dict(date=stamp, services=records)),
        ("graph", f"{region}.graph.json", dict(date=stamp, nodes=nodes, edges=edges)),
    ]:
        blob = encode(data)
        if len(blob) > 25_000_000:
            raise ValueError(f"Too large: {name}")
        files[key] = dict(path=name, bytes=len(blob), sha256=sha256(blob).hexdigest())
        (output / name).write_bytes(blob)
    print(region, len(records), "services,", len(nodes), "nodes,", len(edges), "edges", flush=True)
    return dict(schema_version=VERSION, date=stamp, generated_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
                sources=sources, license="ODbL 1.0", attribution="© OpenStreetMap contributors",
                bounding_box=AREAS[region], coverage="partial", nodes=len(nodes), edges=len(edges),
                services=len(records), counts=dict(sorted(Counter(s["kind"] for s in records).items())), files=files)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inputs", type=Path, required=True, help="Local PBF directory, <slug>.osm.pbf")
    parser.add_argument("--output", type=Path, required=True, help="Empty staging directory")
    parser.add_argument("--base", type=Path, help="Reuse unchanged packs from this verified directory")
    parser.add_argument("--force", action="store_true", help="Rebuild selected regions even if inputs match")
    parser.add_argument("--regions", nargs="+", choices=INPUTS, default=list(INPUTS))
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    if any(args.output.iterdir()):
        parser.error("Use an empty staging directory")
    index, previous = {}, {}
    if args.base:
        from .validate import validate
        validate(args.base)
        previous = json.loads((args.base / "index.json").read_bytes())
    for region in INPUTS:
        if region not in args.regions and not args.base:
            continue
        old = previous.get(region)
        if region in args.regions:
            paths = [args.inputs / f"{slug}.osm.pbf" for slug in INPUTS[region]]
            sources = [metadata(p, slug) for p, slug in zip(paths, INPUTS[region])]
            if old and min(s["timestamp"][:10] for s in sources) < old["date"]:
                raise ValueError(f"Refusing older OSM inputs for {region}")
            if not old or args.force or old["sources"] != sources:
                with TemporaryDirectory() as work:
                    clips = []
                    for pbf in paths:
                        clip = Path(work) / pbf.name
                        subprocess.run(["osmium", "extract", "-s", "simple", "-b",
                                        ",".join(map(str, AREAS[region])), str(pbf), "-o", str(clip)], check=True)
                        clips.append(clip)
                    index[region] = make_region(region, clips, sources, args.output)
                continue
        for file in old["files"].values():
            copyfile(args.base / file["path"], args.output / file["path"])
        index[region] = old
    (args.output / "index.json").write_bytes(encode(index))
    if args.base:
        validate(args.output)


if __name__ == "__main__":
    main()
