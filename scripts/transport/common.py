"""Small fully local GeoJSON extracts for the same extents as the basemap."""
import json
from datetime import datetime, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile

from scripts.build_data.tiles import area_bounds

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "public" / "data" / "v1"


def bounds(region):
    areas = json.loads((ROOT / "scripts/build_data/areas.json").read_text(encoding="utf-8"))
    area = next((a for a in areas if a["id"] == region), None)
    if not area:
        raise ValueError(f"Unknown region {region!r}")
    return area_bounds(area)[1]


def inside(x, y, box):
    return box[0] <= x <= box[2] and box[1] <= y <= box[3]


def feature(kind, mode, coords, name, ref, color, **properties):
    return {
        "type": "Feature",
        "geometry": {"type": "LineString" if kind == "route" else "Point", "coordinates": coords},
        "properties": dict(kind=kind, mode=mode, name=name, ref=ref, color=color, **properties),
    }


def clipped_segments(coords, box):
    """Split at missing/out-of-bounds vertices, never draw a chord over a gap.

    Keep one real vertex just beyond the boundary to allow visual clipping by
    the renderer. Two vertices outside the extract do not form a local edge.
    """
    line = []
    previous = None
    for point in coords:
        if point and inside(*point, box):
            if previous and not line:
                line.append(previous)
            if not line or line[-1] != point:
                line.append(point)
        elif line:
            if point:
                line.append(point)
            if len(line) > 1:
                yield line
            line = []
        previous = point
    if len(line) > 1:
        yield line


def save(layer, region, features, *, output=PUBLIC, **metadata):
    if not features:
        raise ValueError("Refusing to overwrite an existing extract with empty data")
    metadata.update(region_id=region, bounding_box=bounds(region), coverage_status="partial",
                    generated_at=datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"))
    contents = dict(type="FeatureCollection", metadata=metadata, features=features)
    out = output / layer / (region + ".geojson")
    out.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=out.parent, mode="w", encoding="utf-8", delete=False) as handle:
        json.dump(contents, handle, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        handle.write("\n")
    Path(handle.name).replace(out)
    print(f"{out}: {len(features)} features, {out.stat().st_size} bytes")
