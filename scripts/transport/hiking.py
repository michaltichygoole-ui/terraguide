"""Generate signed foot-route lines and guideposts from Geofabrik OSM extracts."""
import argparse
import hashlib
import re
from collections import defaultdict
from pathlib import Path

from .common import PUBLIC, bounds, clipped_segments, feature, inside, save

COLORS = {
    "blue": "#2065B7", "red": "#D93432", "green": "#149351", "yellow": "#EEB000",
    "black": "#38383A", "white": "#FFFFFF", "purple": "#8449AD", "orange": "#E26018"
}


def marked_color(tags):
    symbol = tags.get("osmc:symbol", "").split(":")[0]
    value = (tags.get("colour") or symbol or
             next((key for key in COLORS if tags.get("kct_" + key)), "")).lower()
    if re.fullmatch("#[0-9a-f]{6}", value):
        return value
    return COLORS.get(value)


def extract(path, areas, ways, relations, posts):
    import osmium as osm

    routes = osm.FileProcessor(path, osm.osm.RELATION).with_filter(
        osm.filter.TagFilter(("route", "hiking"), ("route", "foot")))
    updated = routes.header.get("osmosis_replication_timestamp") or routes.header.get("timestamp")
    needed = set()
    for rel in routes:
        if rel.tags.get("type") not in {"route", "superroute"}:
            continue
        members = [member.ref for member in rel.members
                   if member.type == "w" and member.role not in {"platform", "stop"}]
        if members:
            relations[rel.id] = (dict(rel.tags), members)
            needed.update(members)

    signposts = osm.FileProcessor(path, osm.osm.NODE).with_filter(
        osm.filter.TagFilter(("information", "guidepost")))
    for post in signposts:
        position = (post.location.lon, post.location.lat)
        if any(inside(*position, box) for box in areas):
            tags = dict(post.tags)
            attributes = {key: value for key, value in tags.items()
                          if key in {"ele", "destination", "direction", "operator", "hiking"}
                          or key.startswith("destination:")}
            posts[post.id] = feature("guidepost", "hiking", position,
                                     tags.get("name") or tags.get("ref", ""), tags.get("ref", ""),
                                     "#704A2E", osm_id=post.id, **attributes)

    paths = osm.FileProcessor(path, osm.osm.NODE | osm.osm.WAY).with_locations().with_filter(
        osm.filter.EntityFilter(osm.osm.WAY)).with_filter(osm.filter.IdFilter(needed))
    for way in paths:
        coords = [(node.lon, node.lat) if node.location.valid() else None for node in way.nodes]
        if any(p and inside(*p, b) for p in coords for b in areas):
            attributes = {k: way.tags[k] for k in ("sac_scale", "surface", "trail_visibility") if k in way.tags}
            ways[way.id] = (coords, attributes)
    return updated


def route_features(box, ways, relations):
    membership = defaultdict(set)
    for rid, (_, members) in relations.items():
        for mid in members:
            if mid in ways:
                membership[mid].add(rid)

    for rid, (tags, members) in sorted(relations.items()):
        color = marked_color(tags)
        props = {k: tags[k] for k in ("network", "operator", "osmc:symbol", "colour", "distance",
                                      "ascent", "descent", "route") if k in tags}
        props.update(osm_id=rid, marked_color=color is not None)
        ref = tags.get("ref", "")
        name = tags.get("name") or tags.get("destinations") or ref
        for mid in dict.fromkeys(members):
            if mid not in ways:
                continue
            coords, attributes = ways[mid]
            shared = sorted(membership[mid])
            offset = shared.index(rid) - (len(shared) - 1) / 2
            # Keep original OSM way direction for every route, including shared paths.
            for line in clipped_segments(coords, box):
                yield feature("route", "hiking", line, name, ref, color or "#867468",
                              way_id=mid, offset=offset, **props, **attributes)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--regions", required=True, nargs="+")
    parser.add_argument("--pbf", required=True, nargs="+", type=Path,
                        help="Official Geofabrik Czech extracts named <slug>.osm.pbf")
    parser.add_argument("--output", type=Path, default=PUBLIC, help="Data directory for staging")
    args = parser.parse_args()
    areas = {region: bounds(region) for region in args.regions}
    ways, relations, posts, provenance = {}, {}, {}, []
    for path in args.pbf:
        slug = path.name.removesuffix(".osm.pbf").removesuffix("-latest")
        if not re.fullmatch("[a-z]+", slug):
            parser.error("Name each Czech input <slug>.osm.pbf")
        with path.open("rb") as stream:
            checksum = hashlib.file_digest(stream, "sha256").hexdigest()
        updated = extract(path, areas.values(), ways, relations, posts)
        provenance.append(dict(file=path.name, source_updated_at=updated or None, sha256=checksum,
                               url=f"https://download.geofabrik.de/europe/czech-republic/{slug}/{slug}-latest.osm.pbf"))
    dates = [record["source_updated_at"] for record in provenance]
    for region, box in areas.items():
        features = list(route_features(box, ways, relations))
        features += [p for p in posts.values() if inside(*p["geometry"]["coordinates"], box)]
        save("hiking", region, features, output=args.output, source="https://download.geofabrik.de/europe/czech-republic/",
             source_updated_at=min(dates) if all(dates) else None, extracts=provenance,
             attribution="© OpenStreetMap contributors · Geofabrik · ODbL 1.0", license="ODbL 1.0")


if __name__ == "__main__":
    main()
