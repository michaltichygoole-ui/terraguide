"""Offline-only checks for the installed versioned catalog and its payloads."""
from datetime import datetime
from pathlib import Path
import sys

from jsonschema import Draft202012Validator

from catalog import PUBLIC, ROOT, build, lookup_areas, mirror_sights, read


def check_catalog(documents):
    schema = read(ROOT / 'schemas/manifest.schema.json')
    Draft202012Validator.check_schema(schema)
    Draft202012Validator(schema).validate(documents['manifest.json'])
    datasets = documents['manifest.json']['datasets']
    for row in datasets:
        for key in ('generated_at', 'source_updated_at', 'published_at', 'valid_from', 'valid_until'):
            if row.get(key) is not None:
                datetime.fromisoformat(row[key])
        w, s, e, n = row['bounding_box']
        if not (-180 <= w < e <= 180 and -90 <= s < n <= 90 and row['minzoom'] <= row['maxzoom']):
            raise ValueError(f'Bad bounds for {row["region_id"]}')
        if 'valid_until' in row and row['valid_from'] > row['valid_until']:
            raise ValueError('Reversed service dates')
    for src in documents['sources.json']['sources']:
        keys = ('name', 'url', 'type', 'license', 'attribution', 'redistribution', 'coverage', 'limits', 'status')
        if not all(src.get(k) for k in keys) or not src['url'].startswith('https://'):
            raise ValueError('Incomplete provider record')


def check_files(base):
    size = 0
    for path in base.rglob('*'):
        if path.is_symlink():
            raise ValueError(f'Unexpected symlink {path}')
        if path.is_file():
            n = path.stat().st_size
            if n > 50_000_000:
                raise ValueError(f'Oversized regional file {path}')
            size += n
    if size > 700_000_000:
        raise ValueError('Published dataset exceeds 700 MB budget')
    return size


def validate(base=PUBLIC):
    size = check_files(base)
    areas = lookup_areas()
    mirrors = mirror_sights(areas)
    expected = build(base, areas, mirrors)
    check_catalog(expected)
    for path, obj in expected.items():
        if read(base / path) != obj:
            raise ValueError(f'Stale {path}. Run python scripts/build_data/update.py --index')
    for path, data in mirrors.items():
        if (base / path).read_bytes() != data:
            raise ValueError(f'Inconsistent attraction mirror {path}')
    layers = expected['manifest.json']['datasets']
    actual = {f.relative_to(base).as_posix() for layer in ('hiking', 'transport', 'attractions')
              for f in (base / layer).glob('*.json')}
    actual.update(f.relative_to(base).as_posix() for f in base.glob('*/*.geojson'))
    indexed = {d['path'] for d in layers if d['layer'] in ('hiking', 'transport', 'attractions')}
    if actual != indexed:
        raise ValueError(f'Unindexed data or missing file: {sorted(actual ^ indexed)}')
    print(f'Validated {len(areas)} regions, {len(layers)} datasets and {size:,} bytes in {base}')


if __name__ == '__main__':
    validate(Path(sys.argv[1]) if len(sys.argv) > 1 else PUBLIC)
