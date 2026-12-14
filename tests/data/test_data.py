"""Small, offline-only tests. Full catalog validation runs separately."""
import gzip
from tempfile import TemporaryDirectory
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

from jsonschema import ValidationError

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/build_data'))

from archive import get, inflate
from catalog import PUBLIC, lookup_areas, read
from mvt import counts
from tiles import area_bounds, tile_lonlat, tile_paths, tile_xy
from validate import check_catalog
import review


class TileTests(unittest.TestCase):
    def test_roundtrip(self):
        for lon, lat in [(14.414, 50.0873), (-179.9999, -53.1), (179.9999, 84)]:
            x, y = tile_xy(lon, lat, 13)
            a, b = tile_lonlat(x, y, 13)
            self.assertAlmostEqual(a, lon)
            self.assertAlmostEqual(b, lat)

    def test_coverage(self):
        for area in lookup_areas():
            west, south, east, north = area_bounds(area)[1]
            lon, lat = area['center']
            self.assertTrue(west < lon < east and south < lat < north)
            self.assertLessEqual(len(list(tile_paths(area))), 100)

    def test_reject_unsafe_boundaries(self):
        valid = dict(id='test', radius_km=5, z=14)
        for center in [(179.999, 0), (-179.999, 0), (0, 89), (0, -89)]:
            with self.assertRaises(ValueError):
                area_bounds(dict(**valid, center=center))

    def test_download_size_guard(self):
        area = dict(id='test', radius_km=100, z=14, center=(14, 50))
        with self.assertRaises(ValueError):
            list(tile_paths(area))

    def test_tiny_mvt(self):
        # Layer v2 'poi' with one encoded record.
        self.assertEqual({'poi': 1}, counts(b'\x1a\x0b\x0a\x03poi\x12\x02\x18\x01\x78\x02'))

    def test_bad_mvt(self):
        for payload in [b'', b'<html>', b'\x1a\x04\x00', b'\x80' * 12]:
            with self.assertRaises(ValueError):
                counts(payload)

    def test_wrong_range(self):
        with patch('archive.urlopen') as opener:
            opener.return_value.__enter__.return_value.status = 200
            with self.assertRaises(ValueError):
                get('https://example.test/planet', 100, 50)

    def test_bounded_gzip(self):
        with patch('archive.MAX_INFLATED', 20):
            self.assertEqual(b'mvt', inflate(gzip.compress(b'mvt')))
            with self.assertRaises(ValueError):
                inflate(gzip.compress(b'!' * 21))

    def test_schema_rejects_bad_checksum(self):
        sample = read(PUBLIC / 'manifest.json')['datasets'][0]
        bad = dict(sample, checksum='abc')
        docs = {'manifest.json': dict(schema_version='1.0', checksum_algorithm='SHA-256', datasets=[bad])}
        with self.assertRaises(ValidationError):
            check_catalog(docs)

    def test_sha_and_credits(self):
        from hashlib import sha256
        sample = read(PUBLIC / 'manifest.json')['datasets'][0]
        first = sample['files'][0]
        self.assertEqual(first['checksum'], sha256((PUBLIC / first['path']).read_bytes()).hexdigest())
        self.assertIn('© OpenStreetMap contributors', sample['attribution'])
        self.assertIn('© OpenMapTiles', sample['attribution'])


class ReviewTests(unittest.TestCase):
    def test_only_approved_data_paths_copied(self):
        with TemporaryDirectory() as tmp, patch.object(review, 'git', return_value='0'*40):
            path = 'public/data/v1/regions.json'
            with patch.object(review, 'changes', return_value=[path]):
                result = review.package(Path(tmp))
            self.assertEqual(len(result['files']), 1)
            self.assertEqual((Path(tmp) / path).read_bytes(), (ROOT / path).read_bytes())
            with patch.object(review, 'changes', return_value=['package.json']):
                with self.assertRaises(ValueError):
                    review.package(Path(tmp))

    def test_no_files_no_artifact(self):
        with TemporaryDirectory() as tmp, patch.object(review, 'git', return_value=''):
            self.assertFalse(review.package(Path(tmp))['files'])
            self.assertFalse((Path(tmp) / 'review.json').exists())


if __name__ == '__main__':
    unittest.main()
