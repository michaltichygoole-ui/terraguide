"""Generate a reproducible catalog from the bytes that ship with the application."""
from collections import Counter
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess

from mvt import counts
from tiles import area_bounds, tile_paths

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / 'public' / 'data' / 'v1'
AREAS = ROOT / 'scripts' / 'build_data' / 'areas.json'
CATALOG = ['manifest.json', 'regions.json', 'sources.json', 'status.json']
SCHEMA = '1.0'
TILE_ATTRIBUTION = 'OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors'
TILE_LICENSE = 'ODbL-1.0 (OSM data), CC-BY-4.0 (OpenMapTiles schema)'


def now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def encode(obj):
    return (json.dumps(obj, indent=2, ensure_ascii=False, allow_nan=False) + '\n').encode()


def lookup_areas():
    areas = read(AREAS)
    ids = {area['id'] for area in areas}
    if not areas or len(ids) != len(areas) or not all(re.fullmatch('[a-z0-9-]+', k) for k in ids):
        raise ValueError('Missing, duplicate or unsafe area ID')
    return areas


def mirror_sights(areas):
    # Run only the trusted, version-controlled module. Never evaluate incoming data.
    script = "import {sights} from './src/sights.ts'; console.log(JSON.stringify(sights))"
    sights = json.loads(subprocess.check_output(
        ['node', '--experimental-strip-types', '--input-type=module', '-e', script], cwd=ROOT))
    groups = {area['id']: [] for area in areas}
    for item in sights:
        if not (item['url'].startswith('https://') and -180 <= item['lon'] <= 180
                and -90 <= item['lat'] <= 90):
            raise ValueError(f'Invalid attraction {item["id"]}')
        groups[item['region']].append(item)
    return {f'attractions/{key}.json': encode(records) for key, records in groups.items() if records}


def layer_meta(kind, region_id, bounds, count, size, digest, source, license_name,
               attribution, updated, created, minzoom=0, maxzoom=24, **extra):
    return dict(schema_version=SCHEMA, dataset_version=digest[:16], layer=kind,
                region_id=region_id, bounding_box=bounds, source=source,
                license=license_name, attribution=attribution, generated_at=created,
                source_updated_at=updated, published_at=None, feature_count=count,
                file_size=size, checksum=digest, coverage_status='partial',
                minzoom=minzoom, maxzoom=maxzoom, **extra)


def tile_dataset(base, area, bounds, release):
    records, layers = [], Counter()
    digest = sha256()
    for path, _ in tile_paths(area):
        buf = (base / path).read_bytes()
        layers.update(counts(buf))
        records.append(dict(path=path, file_size=len(buf), checksum=sha256(buf).hexdigest()))
        digest.update(buf)
    if not layers['transportation']:
        raise ValueError(f'Incomplete basemap layers for {area["id"]}')
    version = release['dataset_version']
    dataset = layer_meta('tiles', area['id'], bounds, sum(layers.values()),
                         sum(row['file_size'] for row in records), digest.hexdigest(),
                         f'https://btrfs.openfreemap.com/areas/planet/{version}/tiles.pmtiles',
                         TILE_LICENSE, TILE_ATTRIBUTION, release['source_updated_at'],
                         release['generated_at'], area['z'], area['z'],
                         files=records, layer_counts=dict(sorted(layers.items())))
    dataset['dataset_version'] = version
    return dataset


def attraction_dataset(area, bounds, buf, previous):
    rows = json.loads(buf)
    digest = sha256(buf).hexdigest()
    generated = previous.get(digest) or now()
    sources = set()
    west, south, east, north = bounds
    for item in rows:
        if not (west <= item['lon'] <= east and south <= item['lat'] <= north):
            raise ValueError(f'Attraction {item["id"]} lies outside the packaged region')
        sources.add(item['url'].split('/')[2])
    osm = any('openstreetmap' in host for host in sources)
    return layer_meta('attractions', area['id'], bounds, len(rows), len(buf), digest,
                      ', '.join(sorted(sources)), 'Apache-2.0 (text), CC0-1.0 (Wikidata)'
                      + (', ODbL-1.0 (OSM)' if osm else ''),
                      'TerraGuide · Wikidata' + (' · © OpenStreetMap contributors' if osm else ''),
                      None, generated, path=f'attractions/{area["id"]}.json',
                      retrieved_at=max(item['date'] for item in rows))


def overlay_dataset(base, path, bounds):
    buf = (base / path).read_bytes()
    obj = json.loads(buf)
    meta = obj['metadata']
    if (obj['type'] != 'FeatureCollection' or meta['region_id'] != path.stem
            or bounds != meta['bounding_box'] or not obj['features']):
        raise ValueError(f'Invalid coverage or empty layer {path}')
    extra = {k: meta[k] for k in ('valid_from', 'valid_until') if k in meta}
    return layer_meta(path.parent.name, path.stem, bounds, len(obj['features']), len(buf),
                      sha256(buf).hexdigest(), meta['source'], meta['license'], meta['attribution'],
                      meta['source_updated_at'], meta['generated_at'], path=path.as_posix(), **extra)


def search_dataset(base):
    metadata = read(base / 'search/metadata.json')
    buf = (base / 'search/places.json').read_bytes()
    if (metadata['path'] != 'search/places.json' or metadata['checksum'] != sha256(buf).hexdigest()
            or metadata['file_size'] != len(buf) or metadata['feature_count'] != len(json.loads(buf))):
        raise ValueError('Search index mismatch')
    return {**metadata, 'layer': 'search'}


def build(base, areas, mirrored):
    release = read(base / 'tiles/release.json')
    old = read(base / 'manifest.json')['datasets'] if (base / 'manifest.json').exists() else []
    previous = {row['checksum']: row['generated_at'] for row in old if row['layer'] == 'attractions'}
    regions, datasets = [], []
    expected_tiles = set()
    for area in areas:
        indices, bounds = area_bounds(area)
        rid = area['id']
        tiles = tile_dataset(base, area, bounds, release)
        datasets.append(tiles)
        expected_tiles.update(row['path'] for row in tiles['files'])
        sights = f'attractions/{rid}.json'
        if sights in mirrored:
            datasets.append(attraction_dataset(area, bounds, mirrored[sights], previous))
        for kind in ('hiking', 'transport'):
            path = Path(kind) / f'{rid}.geojson'
            if (base / path).is_file():
                datasets.append(overlay_dataset(base, path, bounds))
        regions.append(dict(**area, tiles=indices, bounding_box=bounds,
                            source_updated_at=release['source_updated_at'], coverage_status='partial',
                            layers=[d['layer'] for d in datasets if d['region_id'] == rid]))
    datasets.append(search_dataset(base))
    actual_tiles = {p.relative_to(base).as_posix() for p in (base / 'tiles').rglob('*.pbf')}
    if expected_tiles != actual_tiles:
        raise ValueError('Orphan tiles detected. Rebuild the basemap from the archive.')
    available = {(row['region_id'], row['layer']) for row in datasets}
    lost = {(row['region_id'], row['layer']) for row in old} - available
    if lost:
        raise ValueError(f'Dataset removal denied: {sorted(lost)}')
    statuses = [dict(region_id=d['region_id'], layer=d['layer'], coverage_status=d['coverage_status'],
                     source_updated_at=d['source_updated_at'], valid_until=d.get('valid_until'))
                for d in datasets]
    sources = read(ROOT / 'scripts/build_data/providers.json')
    for provider in sources:
        provider['source_updated_at'] = min(
            (d['source_updated_at'] for d in datasets
             if d['layer'] in provider['layers'] and d['source_updated_at']
             and (provider['layers'] != ['hiking'] or d['source'].startswith(provider['url']))), default=None)
    return {
        'manifest.json': dict(schema_version=SCHEMA, checksum_algorithm='SHA-256', datasets=datasets),
        'regions.json': dict(schema_version=SCHEMA, regions=regions),
        'sources.json': dict(schema_version=SCHEMA, sources=sources),
        'status.json': dict(schema_version=SCHEMA, datasets=statuses),
    }
