"""Extract stop membership and representative line geometries from a GTFS ZIP.

Use python -m scripts.transport.gtfs --help. No network, ZIP extraction or
departure predictions. A feed's dates describe service days, not file age.
"""
import argparse
import csv
import hashlib
import io
import re
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from math import cos, radians
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
from zoneinfo import ZoneInfo

from .common import PUBLIC, bounds, clipped_segments, feature, inside, save

MODES = {"0": "tram", "1": "metro", "2": "rail", "3": "bus", "4": "ferry",
         "5": "tram", "6": "cablecar", "7": "funicular", "11": "trolleybus", "12": "monorail"}
DAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")


def verify_zip(archive):
    """Process known root files as streams. Reject path tricks and oversized ZIPs."""
    items = archive.infolist()
    if (len(items) > 100 or len({entry.filename for entry in items}) != len(items)
            or sum(entry.file_size for entry in items) > 512 * 1024**2):
        raise ValueError("ZIP too large or duplicate filenames")
    for entry in items:
        if (not re.fullmatch(r"[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+", entry.filename)
                or entry.flag_bits & 1 or entry.compress_type not in (ZIP_DEFLATED, ZIP_STORED)
                or entry.file_size > 200 * max(1, entry.compress_size)):
            raise ValueError("Unsupported or unsafe ZIP member")
    required = {"agency.txt", "stops.txt", "routes.txt", "trips.txt", "stop_times.txt"}
    if not required.issubset(archive.namelist()):
        raise ValueError("Incomplete GTFS ZIP")


def rows(archive, table):
    name = table + ".txt"
    if name in archive.namelist():
        with io.TextIOWrapper(archive.open(name), encoding="utf-8-sig", newline="") as stream:
            yield from csv.DictReader(stream, strict=True)


def day(raw):
    return datetime.strptime(raw, "%Y%m%d").date()


def gtfs_time(service_day, clock, timezone_name):
    """GTFS service times count from local noon minus 12h, including 24:xx+."""
    if not re.fullmatch(r"\d{1,2}:[0-5]\d:[0-5]\d", clock):
        raise ValueError(f"Invalid GTFS time {clock!r}")
    hour, minute, second = map(int, clock.split(":"))
    zone = ZoneInfo(timezone_name)
    noon = datetime.combine(service_day, datetime.min.time(), zone).replace(hour=12)
    elapsed = timedelta(hours=hour - 12, minutes=minute, seconds=second)
    return (noon.astimezone(timezone.utc) + elapsed).astimezone(zone)


def service_days(calendar, exceptions, first, last):
    if first > last or (last - first).days > 730:
        raise ValueError("Expected a feed covering at most two years")
    active = defaultdict(set)
    for row in calendar:
        d = max(day(row["start_date"]), first)
        stop = min(day(row["end_date"]), last)
        while d <= stop:
            if row[DAYS[d.weekday()]] == "1":
                active[row["service_id"]].add(d)
            d += timedelta(days=1)
    for row in exceptions:
        d = day(row["date"])
        if first <= d <= last:
            service = active[row["service_id"]]
            if row["exception_type"] == "1":
                service.add(d)
            elif row["exception_type"] == "2":
                service.discard(d)
            else:
                raise ValueError("Invalid calendar exception")
    return active


def coordinate(row, key):
    lon, lat = float(row[key + "_lon"]), float(row[key + "_lat"])
    if not (-180 <= lon <= 180 and -90 <= lat <= 90):
        raise ValueError("Invalid GTFS coordinates")
    return round(lon, 7), round(lat, 7)


def color(row):
    raw = row.get("route_color", "")
    return "#" + raw if re.fullmatch("[0-9A-Fa-f]{6}", raw) else "#306590"


def route_ref(r):
    return r.get("route_short_name") or r.get("route_long_name") or r["route_id"]


def local_features(archive, box):
    verify_zip(archive)
    info = next(rows(archive, "feed_info"), {})
    agencies = list(rows(archive, "agency"))
    timezones = sorted({row["agency_timezone"] for row in agencies})
    for zone in timezones:
        ZoneInfo(zone)
    calendar = list(rows(archive, "calendar"))
    exceptions = list(rows(archive, "calendar_dates"))
    dates = [day(e["date"]) for e in exceptions if e["exception_type"] == "1"]
    first = (day(info["feed_start_date"]) if info.get("feed_start_date")
             else min([day(r["start_date"]) for r in calendar] + dates))
    last = (day(info["feed_end_date"]) if info.get("feed_end_date")
            else max([day(r["end_date"]) for r in calendar] + dates))
    services = service_days(calendar, exceptions, first, last)
    stops = {}
    for row in rows(archive, "stops"):
        if row.get("location_type", "") in ("", "0") and inside(*coordinate(row, "stop"), box):
            stops[row["stop_id"]] = row
    routes = {r["route_id"]: r for r in rows(archive, "routes") if r["route_type"] in MODES}
    trips = {t["trip_id"]: (t["route_id"], t.get("shape_id", ""), len(services[t["service_id"]]))
             for t in rows(archive, "trips")
             if t["route_id"] in routes and services.get(t["service_id"])}
    members = defaultdict(set)
    local_trips = set()
    for row in rows(archive, "stop_times"):
        stop, tid = row["stop_id"], row["trip_id"]
        if stop not in stops or tid not in trips:
            continue
        if row.get("pickup_type") == "1" and row.get("drop_off_type") == "1":
            continue
        local_trips.add(tid)
        rid = trips[tid][0]
        members[stop, MODES[routes[rid]["route_type"]]].add(rid)

    # Count the number of departures per pattern, not the number of sampled vertices.
    frequencies = defaultdict(Counter)
    for tid in sorted(local_trips):
        rid, shape, count = trips[tid]
        if shape:
            frequencies[rid][shape] += count
    primary = {rid: counter.most_common(1)[0][0] for rid, counter in frequencies.items()}
    wanted = set(primary.values())
    shapes = defaultdict(list)
    for row in rows(archive, "shapes"):
        if row["shape_id"] in wanted:
            shapes[row["shape_id"]].append((int(row["shape_pt_sequence"]), coordinate(row, "shape_pt")))
    features = []
    for rid, shape in primary.items():
        route = routes[rid]
        coords = [p for _, p in sorted(shapes[shape])]
        for line in clipped_segments(coords, box):
            features.append(feature("route", MODES[route["route_type"]], line,
                                    route.get("route_long_name") or route_ref(route),
                                    route_ref(route), color(route), route_id=rid, shape_id=shape))

    # Group only identically named nearby platforms of the same mode. Retain
    # one real coordinate instead of interpolating an unverified station entrance.
    groups = defaultdict(list)
    for (stop_id, mode), rids in sorted(members.items()):
        stop = stops[stop_id]
        coord = coordinate(stop, "stop")
        group = groups[stop["stop_name"], mode]
        for representative, ids, services_here in group:
            x, y = representative
            if ((coord[0] - x) * cos(radians(y)))**2 + (coord[1] - y)**2 <= (180 / 111200)**2:
                ids.append(stop_id)
                services_here.update(rids)
                break
        else:
            group.append((coord, [stop_id], rids.copy()))

    for (name, mode), group in groups.items():
        for coord, ids, rids in group:
            ordered = sorted((routes[rid] for rid in rids), key=lambda r: (route_ref(r), r["route_id"]))
            lines = list(dict.fromkeys(route_ref(r) for r in ordered))
            accessibility = {stops[key].get("wheelchair_boarding") or "0" for key in ids}
            features.append(feature("stop", mode, coord, name, ", ".join(lines), color(ordered[0]),
                                    lines=lines, stop_ids=ids,
                                    wheelchair_boarding=next(iter(accessibility)) if len(accessibility) == 1 else "0"))

    transfer_count = sum(1 for r in rows(archive, "transfers")
                         if r.get("from_stop_id") in stops and r.get("to_stop_id") in stops)
    metadata = dict(agency_timezones=timezones, valid_from=first.isoformat(), valid_until=last.isoformat(),
                    local_transfer_records=transfer_count, service_scope="all scheduled days in validity window",
                    line_scope="most frequent local shape per route; stops cover all local variants")
    return features, metadata


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("region")
    parser.add_argument("--source", required=True, help="Verified public feed URL")
    parser.add_argument("--updated", required=True, help="Source timestamp, e.g. HTTP Last-Modified in UTC ISO 8601")
    parser.add_argument("--license", required=True)
    parser.add_argument("--attribution", required=True)
    parser.add_argument("--output", type=Path, default=PUBLIC, help="Data directory for staging")
    args = parser.parse_args()
    if args.archive.stat().st_size > 128 * 1024**2:
        parser.error("Compressed ZIP exceeds 128 MiB")
    if not args.source.startswith("https://") or not args.updated.endswith("Z"):
        parser.error("Expected HTTPS source and UTC timestamp")
    updated = datetime.fromisoformat(args.updated).isoformat().replace("+00:00", "Z")
    with args.archive.open("rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    with ZipFile(args.archive) as z:
        features, meta = local_features(z, bounds(args.region))
    save("transport", args.region, features, output=args.output, **meta, attribution=args.attribution,
         source=args.source, source_updated_at=updated, source_sha256=digest, license=args.license)


if __name__ == "__main__":
    main()
