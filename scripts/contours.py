"""Build the bundled Krkonoše contour lines from the pinned Copernicus GLO-30 tile."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
TILE = "Copernicus_DSM_COG_10_N50_00_E015_00_DEM"
SOURCE = f"https://copernicus-dem-30m.s3.amazonaws.com/{TILE}/{TILE}.tif"
SHA256 = "4d66fd83db00566a1da0198819dd72691339633a6901f88f501e5161933f4335"
CREDIT = ("produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence "
          "and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; "
          "all rights reserved.")


def encode(points):
    """Encoded Polyline, lat/lon pairs in units of 1e-5 degree."""
    previous = [0, 0]
    result = []
    for lon, lat in points:
        for i, value in enumerate((lat, lon)):
            current = round(value * 100000)
            delta = current - previous[i]
            previous[i] = current
            n = delta << 1 if delta >= 0 else ~(delta << 1)
            while n >= 32:
                result.append(chr((n & 31) + 95))
                n >>= 5
            result.append(chr(n + 63))
    return "".join(result)


def build(tile, temp, output=ROOT / "src/contours-krkonose.json"):
    regions = json.loads((ROOT / "public/data/v1/regions.json").read_text())["regions"]
    bounds = next(r["bounding_box"] for r in regions if r["id"] == "krkonose")
    if not tile.exists():
        subprocess.run(["curl", "-fsSL", "--retry", "2", SOURCE, "-o", tile], check=True)
    if hashlib.sha256(tile.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Unexpected elevation source. Review provenance before updating.")

    # Derive the contours with a buffer and clip in WGS84 after metric simplification.
    dem, raw, clipped = temp / "local.tif", temp / "raw.json", temp / "lines.json"
    subprocess.run(["gdalwarp", "-q", "-of", "GTiff", "-t_srs", "EPSG:32633",
                    "-te_srs", "EPSG:4326", "-te", "15.43", "50.54", "15.94", "50.88",
                    "-tr", "60", "60", "-r", "average", tile, dem], check=True)
    subprocess.run(["gdal_contour", "-q", "-a", "ele", "-i", "50", "-f", "GeoJSON",
                    dem, raw], check=True)
    subprocess.run(["ogr2ogr", "-t_srs", "EPSG:4326", "-f", "GeoJSON", "-simplify", "16",
                    "-clipdst", *map(str, bounds), "-lco", "COORDINATE_PRECISION=5",
                    clipped, raw], check=True)
    levels = {}
    for feature in json.loads(clipped.read_text())["features"]:
        geometry = feature["geometry"]
        parts = geometry["coordinates"]
        if geometry["type"] == "LineString":
            parts = [parts]
        elif geometry["type"] != "MultiLineString":
            raise ValueError("Unexpected contour geometry")
        height = int(feature["properties"]["ele"])
        for part in parts:
            if len(part) >= 2:
                levels.setdefault(height, []).append(encode(part))
    if sorted(levels) != list(range(350, 1600, 50)):
        raise ValueError("Unexpected contour levels")
    result = {"credit": CREDIT, "source": SOURCE, "sha256": SHA256, "bounds": bounds,
              "levels": dict(sorted(levels.items()))}
    output.write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        folder = Path(work)
        build(Path(sys.argv[1]) if len(sys.argv) > 1 else folder / "source.tif", folder)
