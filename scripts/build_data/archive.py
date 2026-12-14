"""Read selected raw MVT blocks from the published planet *archive* only."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from functools import lru_cache
import gzip
import io
import re
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from pmtiles.tile import (
    Compression, TileType, deserialize_directory, deserialize_header, find_tile, zxy_to_tileid
)

from tiles import tile_paths

BASE = 'https://btrfs.openfreemap.com'
MAX_BLOCK = 4_000_000
MAX_INFLATED = 8_000_000

def get(url, start=None, length=1_000_000):
    if not 0 < length <= MAX_BLOCK:
        raise ValueError('Unsafe block length')
    headers = {'User-Agent': 'TerraGuide/0.1 (offline regional map builder)'}
    if start is not None:
        interval = f'{start}-{start + length - 1}'
        headers['Range'] = f'bytes={interval}'
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers=headers), timeout=30) as response:
                if start is not None and (response.status != 206 or not
                    response.headers.get('Content-Range', '').startswith(f'bytes {interval}/')):
                    raise ValueError('Missing or mismatched HTTP byte range')
                buf = response.read(length + 1)
                if len(buf) > length or (start is not None and len(buf) != length):
                    raise ValueError('Incorrect archive length')
                return buf
        except (URLError, TimeoutError) as error:
            if attempt == 2 or (isinstance(error, HTTPError) and error.code not in (500,502,503,504)):
                raise
            time.sleep(2 ** attempt)

def latest_release():
    files = get(f'{BASE}/files.txt').decode()
    versions = re.findall(r'^areas/planet/([0-9]{8}_[0-9]{6}_pt)/tiles\.pmtiles$', files, re.M)
    return max(versions)

def inflate(block):
    with gzip.GzipFile(fileobj=io.BytesIO(block)) as stream:
        raw = stream.read(MAX_INFLATED + 1)
        if not raw or len(raw) > MAX_INFLATED:
            raise ValueError('Empty or oversized tile')
        return raw

class Archive:
    def __init__(self, version):
        if not re.fullmatch(r'[0-9]{8}_[0-9]{6}_pt', version):
            raise ValueError('Bad release ID')
        base = f'{BASE}/areas/planet/{version}'
        self.osm_date = date.fromisoformat(get(f'{base}/osm_date', length=100).decode().strip()).isoformat()
        self.version = version
        self.url = base + '/tiles.pmtiles'
        self.header = h = deserialize_header(get(self.url, 0, 127))
        if (h['tile_type'] != TileType.MVT or h['tile_compression'] != Compression.GZIP or
                h['internal_compression'] != Compression.GZIP):
            raise ValueError('Unsupported archive format')

    @lru_cache(maxsize=32)
    def directory(self, offset, length):
        data = get(self.url, offset, length)
        inflate(data)  # bound decompressed length before passing data to PMTiles
        return deserialize_directory(data)

    def locate(self, xyz):
        h = self.header
        tile = zxy_to_tileid(*xyz)
        directory = self.directory(h['root_offset'], h['root_length'])
        for _ in range(4):
            entry = find_tile(directory, tile)
            if entry is None:
                break
            if entry.run_length > 0:
                return h['tile_data_offset'] + entry.offset, entry.length
            directory = self.directory(h['leaf_directory_offset'] + entry.offset, entry.length)
        raise ValueError(f'Missing tile {xyz}')

    def fetch(self, areas, dest):
        # Adjacent Hilbert tile IDs often occupy contiguous byte ranges.
        requested = dict(pair for area in areas for pair in tile_paths(area))
        if len(requested) > 1000:
            raise ValueError('Limit one release to 1,000 XYZ files')
        blocks = sorted((*self.locate(xyz), path) for path, xyz in requested.items())
        if sum(size for _, size, _ in blocks) > 200_000_000:
            raise ValueError('Selection exceeds compressed size budget')
        batches = []
        for start, size, path in blocks:
            if not batches or batches[-1][1] != start or start + size - batches[-1][0] > MAX_BLOCK:
                batches.append([start, start, []])
            group = batches[-1]
            group[1] += size
            group[2].append((start, size, path))
        print(f'{len(requested)} tiles, {len(batches)} ranges, {sum(b-a for a,b,_ in batches):,} bytes', flush=True)
        def save_batch(batch):
            start, end, rows = batch
            payload = get(self.url, start, end - start)
            for offset, size, path in rows:
                buf = inflate(payload[offset - start:offset - start + size])
                target = dest / path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(buf)
        with ThreadPoolExecutor(max_workers=2) as pool:
            list(pool.map(save_batch, batches))
