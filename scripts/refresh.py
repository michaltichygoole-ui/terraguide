"""Prepare a review-only update of mobility, ranking or contour data."""
import argparse
from datetime import datetime, timedelta, timezone
from hashlib import file_digest
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import time
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request

from scripts.mobility.sources import INPUTS, PUBLIC, ROOT, source

AGENT = "TerraGuide/0.2 (https://github.com/michaltichygoole-ui/terraguide; offline data refresh)"
MIB = 1024 * 1024
RANKING = ROOT / "src" / "ranking-evidence.json"


class SameOrigin(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urlsplit(newurl)
        if target.scheme != "https" or target.netloc != urlsplit(req.full_url).netloc:
            raise ValueError(f"Unexpected redirect from {req.host}")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, path, limit):
    """Stream bounded HTTPS responses. Respect throttling and explicit retry times."""
    opener = build_opener(SameOrigin)
    req = Request(url, headers={"User-Agent": AGENT})
    for attempt in range(3):
        try:
            with opener.open(req, timeout=90) as response:
                size = int(response.headers.get("Content-Length", 0))
                if response.status != 200 or not 0 <= size <= limit:
                    raise ValueError(f"Unexpected response for {path.name}")
                with path.open("wb") as stream:
                    while chunk := response.read(MIB):
                        if stream.tell() + len(chunk) > limit:
                            raise ValueError(f"Too large: {path.name}")
                        stream.write(chunk)
                    if not stream.tell() or (size and stream.tell() != size):
                        raise ValueError(f"Incomplete download: {path.name}")
            return
        except HTTPError as exc:
            if attempt == 2 or exc.code not in {500, 502, 503, 504} or exc.headers.get("Retry-After"):
                raise
        except (URLError, TimeoutError):
            if attempt == 2:
                raise
        time.sleep(2 ** (attempt + 1))


def trail_updates(work, regions, index, force):
    """Reuse the verified mobility archives. Czech hiking has its own refresh."""
    from scripts.transport.common import PUBLIC as catalog, bounds, save
    from scripts.transport.hiking import extract, route_features
    providers = {"rome": "OpenStreetMap Italia", "sal": "Geofabrik", "barcelona": "BBBike",
                 "vienna": "BBBike", "paris": "BBBike", "tokyo": "BBBike", "london": "BBBike"}
    for region in regions:
        if region not in providers:
            continue
        target = catalog / "hiking" / (region + ".geojson")
        old = json.loads(target.read_bytes())["metadata"] if target.exists() else {}
        record, = index[region]["sources"]
        if record["timestamp"] < old.get("source_updated_at", ""):
            raise ValueError(f"Refusing older trails for {region}")
        if not force and old.get("extracts") == [record]:
            continue
        slug, = INPUTS[region]
        box = bounds(region)
        archive = work / (slug + ".osm.pbf")
        clip = work / (region + ".trails.pbf")
        subprocess.run(["osmium", "extract", "-s", "complete_ways", "-b", ",".join(map(str, box)),
                        str(archive), "-o", str(clip)], check=True)
        ways, relations, posts = {}, {}, {}
        extract(clip, [box], ways, relations, posts)
        clip.unlink()
        features = list(route_features(box, ways, relations))
        if not features:
            raise ValueError(f"No mapped routes in {region}")
        features.extend(posts.values())
        save("hiking", region, features, output=work, source=record["url"],
             source_updated_at=record["timestamp"], extracts=[record], license="ODbL 1.0",
             attribution=f"© OpenStreetMap contributors · {providers[region]} · ODbL 1.0")
        yield work / "hiking" / target.name, target


def mobility(work, region, force):
    regions = list(INPUTS) if region == "all" else [region]
    if shutil.disk_usage(work).free < (4096 if region == "all" else 1280) * MIB:
        raise ValueError("Insufficient space for OSM staging")
    for slug in sorted({s for key in regions for s in INPUTS[key]}):
        print(f"Fetching {slug}…", flush=True)
        fetch(source(slug), work / f"{slug}.osm.pbf", 384 * MIB)
    stage = work / "mobility"
    # --base validates the previous release, checks source dates and validates the result.
    subprocess.run([sys.executable, "-m", "scripts.mobility.build", "--inputs", work,
                    "--output", stage, "--base", PUBLIC, "--regions", *regions,
                    *(["--force"] if force else [])], cwd=ROOT, check=True)
    files = [(path, PUBLIC / path.name) for path in sorted(stage.glob("*.json"))]
    files.extend(trail_updates(work, regions, json.loads((stage / "index.json").read_bytes()), force))
    return files


def ranking(work, today):
    first = today.replace(year=today.year - 1, day=1)
    last = today.replace(day=1) - timedelta(days=1)
    ids = json.loads(subprocess.check_output([
        "node", "--input-type=module", "-e",
        'import { sights } from "./src/sights.ts"; console.log(JSON.stringify(sights.map(s => s.id)))',
    ], cwd=ROOT))
    previous = json.loads(RANKING.read_bytes())
    if previous["checked"] > today.isoformat():
        raise ValueError("Ranking snapshot is newer than the check date")
    for key in sorted({i for i in ids if re.fullmatch(r"Q[0-9]+", i)}):
        entity = work / f"{key}.json"
        time.sleep(1)
        fetch(f"https://www.wikidata.org/wiki/Special:EntityData/{key}.json", entity, 4 * MIB)
        item = json.loads(entity.read_bytes())["entities"][key]
        if item["lastrevid"] < previous["summary"].get(key, {}).get("revision", 0):
            raise ValueError(f"Older Wikidata revision for {key}")
        title = item["sitelinks"].get("enwiki", {}).get("title", "")
        if not title or "#" in title or title.startswith(("Category:", "List of ")):
            continue
        article = quote(title.replace(" ", "_"), safe="")
        url = ("https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/"
               f"en.wikipedia/all-access/user/{article}/monthly/{first:%Y%m%d}00/{last:%Y%m%d}00")
        stats = work / f"{key}.views.json"
        time.sleep(1)
        try:
            fetch(url, stats, MIB)
        except HTTPError as exc:
            if exc.code != 404:
                raise
            stats.unlink(missing_ok=True)
            continue
        if len(json.loads(stats.read_bytes())["items"]) != 12:
            # Unknown readership has no signal. The compiler checks every retained month.
            stats.unlink()
    candidate = work / RANKING.name
    candidate.write_bytes(subprocess.check_output(
        ["node", "scripts/ranking.mjs", work, work, today.isoformat()], cwd=ROOT))
    data = json.loads(candidate.read_bytes())
    count = sum("views" in row for row in data["summary"].values())
    if not count:
        raise ValueError("No complete Wikimedia series")
    print(f"{len(data['summary'])} Wikidata records and {count} complete annual series")
    return [(candidate, RANKING)]


def contours(work):
    from scripts.contours import SOURCE, build
    tile = work / "source.tif"
    fetch(SOURCE, tile, 64 * MIB)
    output = work / "contours-krkonose.json"
    # The builder pins elevation bytes and rejects changes pending human review.
    build(tile, work, output)
    return [(output, ROOT / "src" / output.name)]


def package(files, out):
    rows = []
    for path, target in files:
        if target.exists() and path.read_bytes() == target.read_bytes():
            continue
        relative = target.relative_to(ROOT)
        dest = out / relative
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, dest)
        with dest.open("rb") as stream:
            rows.append(dict(path=relative.as_posix(), bytes=dest.stat().st_size,
                             sha256=file_digest(stream, "sha256").hexdigest()))
    if rows:
        base = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
        (out / "review.json").write_text(json.dumps(dict(base_commit=base, files=rows), indent=2) + "\n")
    print(f"Changed files: {len(rows)}. Review hashes in review.json." if rows
          else "No changes. No review bundle needed.")
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as stream:
            stream.write(f"changed={'true' if rows else 'false'}\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("layer", choices=["mobility", "ranking", "contours"])
    parser.add_argument("--region", default="all", choices=["all", *INPUTS])
    parser.add_argument("--force", action="store_true", help="Re-extract matching OSM sources")
    args = parser.parse_args()
    out = ROOT / "generated" / "supplement-review"
    if out.exists():
        parser.error(f"Review or move {out} before refreshing again")
    with TemporaryDirectory() as temp:
        work = Path(temp)
        if args.layer != "mobility":
            if args.region != "all" or args.force:
                parser.error("--force and regional selection apply to mobility only")
            files = contours(work) if args.layer == "contours" else ranking(work, datetime.now(timezone.utc).date())
        else:
            files = mobility(work, args.region, args.force)
        package(files, out)


if __name__ == "__main__":
    main()
