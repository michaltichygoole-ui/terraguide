"""Refresh a complete layer locally. Leaves source publication to the caller."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from .common import PUBLIC, ROOT

PID = "https://data.pid.cz/PID_GTFS.zip"
GEOFABRIK = "https://download.geofabrik.de/europe/czech-republic/{0}/{0}-latest.osm.pbf"
GROUPS = {
    ("prague", "karlstejn"): ("stredocesky",),
    ("krkonose",): ("kralovehradecky", "liberecky"),
    ("cesky-krumlov",): ("jihocesky",),
}
MIB = 1024 * 1024


def fetch(url, destination=None):
    """Bound downloads, reject unexpected hosts, back off on temporary errors."""
    method = "GET" if destination else "HEAD"
    req = Request(url, method=method, headers={"User-Agent": "TerraGuide/1.0 (scheduled data build)"})
    for attempt in range(3):
        try:
            with urlopen(req, timeout=90) as response:
                target = urlparse(response.url)
                if target.scheme != "https" or target.hostname != urlparse(url).hostname:
                    raise ValueError(f"Unexpected data origin {target.hostname}")
                modified = parsedate_to_datetime(response.headers["Last-Modified"]).astimezone(timezone.utc)
                if destination:
                    limit = (128 if url == PID else 320) * MIB
                    size = int(response.headers.get("Content-Length", 0))
                    if size < 0 or size > limit:
                        raise ValueError(f"Unexpected size from {url}")
                    with destination.open("wb") as stream:
                        while chunk := response.read(MIB):
                            if stream.tell() + len(chunk) > limit:
                                raise ValueError(f"Download too large for {url}")
                            stream.write(chunk)
                        if not stream.tell() or (size and stream.tell() != size):
                            raise ValueError(f"Incomplete data from {url}")
                return modified.isoformat().replace("+00:00", "Z"), target.path
        except HTTPError as exc:
            if exc.code not in {500, 502, 503, 504} or attempt == 2 or exc.headers.get("Retry-After"):
                raise
        except (URLError, TimeoutError):
            if attempt == 2:
                raise
        time.sleep(2 ** (attempt + 1))


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def current(layer, region):
    path = PUBLIC / layer / (region + ".geojson")
    return json.loads(path.read_text(encoding="utf-8"))["metadata"] if path.is_file() else {}


def run(module, stage, *args):
    subprocess.run([sys.executable, "-m", "scripts.transport." + module,
                    "--output", stage, *args], check=True, cwd=ROOT, timeout=900)


def transport(stage, force):
    regions = ("prague", "karlstejn")
    existing = [current("transport", region) for region in regions]
    if not force and all(e.get("source") == PID for e in existing):
        modified, _ = fetch(PID)
        if all(e.get("source_updated_at") == modified for e in existing):
            return
    archive = stage / "pid.zip"
    modified, _ = fetch(PID, archive)
    checksum = digest(archive)
    if not force and all(e.get("source_sha256") == checksum for e in existing):
        return
    for region in regions:
        run("gtfs", stage, archive, region, "--source", PID, "--updated", modified,
            "--license", "CC BY 4.0", "--attribution", "ROPID · PID GTFS (modified) · CC BY 4.0")


def hiking(stage, force):
    for regions, slugs in GROUPS.items():
        existing = [current("hiking", region) for region in regions]
        urls = [GEOFABRIK.format(slug) for slug in slugs]
        if not force and all(e.get("source_updated_at") for e in existing):
            # Geofabrik redirects ...-latest.osm.pbf to a dated snapshot.
            snapshots = [re.search(r"-(\d{6})\.osm\.pbf$", fetch(url)[1]) for url in urls]
            if all(match and all(e["source_updated_at"][2:10].replace("-", "") == match[1]
                                 for e in existing) for match in snapshots):
                continue
        paths = []
        for slug, url in zip(slugs, urls):
            path = stage / (slug + ".osm.pbf")
            fetch(url, path)
            paths.append(path)
        checksums = [digest(path) for path in paths]
        if not force and all([x.get("sha256") for x in e.get("extracts", [])] == checksums for e in existing):
            continue
        run("hiking", stage, "--regions", *regions, "--pbf", *paths)


def promote(stage, layer):
    candidates = sorted((stage / layer).glob("*.geojson"))
    for path in candidates:
        previous = current(layer, path.stem)
        data = json.loads(path.read_text(encoding="utf-8"))
        meta = data["metadata"]
        if not data["features"] or not meta.get("source_updated_at"):
            raise ValueError(f"Incomplete package: {path.name}")
        if (previous.get("source_updated_at") or "") > meta["source_updated_at"]:
            raise ValueError(f"Source is older than deployed extract: {path.name}")
        if layer == "transport" and meta["valid_until"] < datetime.now(timezone.utc).date().isoformat():
            raise ValueError(f"Feed already expired: {path.name}")
    for path in candidates:
        (PUBLIC / layer).mkdir(parents=True, exist_ok=True)
        path.replace(PUBLIC / layer / path.name)
    print(f"{len(candidates)} {layer} packages updated")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--layer", required=True, choices=["hiking", "transport"])
    parser.add_argument("--force", action="store_true", help="Reprocess unchanged sources")
    args = parser.parse_args()
    if shutil.disk_usage(ROOT).free < 1024 * MIB:
        parser.error("Provide at least 1 GiB of free disk space")
    with TemporaryDirectory(dir=ROOT, prefix=".overlay-") as directory:
        stage = Path(directory)
        (transport if args.layer == "transport" else hiking)(stage, args.force)
        promote(stage, args.layer)


if __name__ == "__main__":
    main()
