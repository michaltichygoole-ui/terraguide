from datetime import date
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from zipfile import BadZipFile, ZipFile

from scripts.transport.common import PUBLIC, bounds, clipped_segments
from scripts.transport.gtfs import gtfs_time, local_features, service_days, verify_zip
from scripts.transport.hiking import marked_color, route_features
from scripts.transport import refresh


def archive(shapes=True, extra=None):
    """Small synthetic feed. Only the first trip is active, with two nearby platforms."""
    files = {
        "agency": "agency_name,agency_url,agency_timezone\nDemo,https://example.org,Europe/Prague",
        "feed_info": "feed_start_date,feed_end_date\n20261214,20261217",
        "calendar_dates": "service_id,date,exception_type\nA,20261214,1\nB,20261218,1",
        "trips": "route_id,service_id,trip_id,shape_id\n1,A,first,G\n2,B,other,H",
        "routes": "route_id,route_type,route_short_name,route_color\n1,0,9,D40404\n2,3,111,12AB34",
        "stops": ("stop_id,stop_name,stop_lat,stop_lon,location_type,wheelchair_boarding\n"
                  "A,Most,50.08,14.41,0,1\nB,Most,50.0801,14.4101,0,1\n"
                  "C,Far,49.5,14.41,0,1\nZ,Portal,50.08,14.41,2,1"),
        "stop_times": ("trip_id,stop_id,stop_sequence,departure_time\n"
                       "first,A,1,25:10:00\nfirst,B,2,25:11:00\nfirst,C,3,25:20:00\n"
                       "first,Z,4,25:23:00\nother,A,1,07:30:00"),
        "transfers": "from_stop_id,to_stop_id,transfer_type\nA,B,0",
    }
    if shapes:
        files["shapes"] = ("shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\n"
                           "G,50.081,14.412,2\nG,50.080,14.41,1")
    buf = io.BytesIO()
    with ZipFile(buf, "w") as z:
        for name, body in files.items():
            z.writestr(name + ".txt", body)
        if extra:
            z.writestr(extra, "")
    return ZipFile(buf)


class GTFS(unittest.TestCase):
    def test_calendar_exceptions(self):
        calendar = [dict(service_id="weekday", start_date="20261214", end_date="20261215",
                         monday="1", tuesday="0")]
        exceptions = [dict(service_id="weekday", date="20261214", exception_type="2"),
                      dict(service_id="weekday", date="20261215", exception_type="1")]
        days = service_days(calendar, exceptions, date(2026, 12, 14), date(2026, 12, 15))
        self.assertEqual(days["weekday"], {date(2026, 12, 15)})

    def test_after_midnight(self):
        result = gtfs_time(date(2026, 12, 14), "25:48:00", "Europe/Prague")
        self.assertEqual(result.isoformat(), "2026-12-15T01:48:00+01:00")
        with self.assertRaises(ValueError):
            gtfs_time(date(2026, 12, 14), "25:61:00", "Europe/Prague")

    def test_local_service_and_sorted_shape(self):
        with archive() as z:
            features, meta = local_features(z, bounds("prague"))
        self.assertEqual(meta["valid_until"], "2026-12-17")
        self.assertEqual(meta["local_transfer_records"], 1)
        route, stop = features
        self.assertEqual(route["geometry"]["coordinates"], [(14.41, 50.08), (14.412, 50.081)])
        self.assertEqual(route["properties"]["color"], "#D40404")
        self.assertEqual(stop["properties"]["lines"], ["9"])
        self.assertEqual(stop["properties"]["wheelchair_boarding"], "1")
        self.assertEqual(stop["properties"]["stop_ids"], ["A", "B"])

    def test_no_shape_no_invented_line(self):
        with archive(shapes=False) as z:
            features, _ = local_features(z, bounds("prague"))
        self.assertEqual([f["properties"]["kind"] for f in features], ["stop"])

    def test_archive_path_traversal(self):
        with archive(extra="../stops.txt") as z:
            with self.assertRaisesRegex(ValueError, "unsafe"):
                verify_zip(z)

    def test_truncated_zip_fails_closed(self):
        with self.assertRaises(BadZipFile):
            with ZipFile(io.BytesIO(b"PK")) as z:
                verify_zip(z)


class Trails(unittest.TestCase):
    def test_gaps_and_excursions(self):
        line = [(1, 1), (2, 1), None, (1, 2), (3, 5), (5, 6), (2, 2)]
        result = list(clipped_segments(line, [0, 0, 3, 3]))
        self.assertEqual(result, [[(1, 1), (2, 1)], [(1, 2), (3, 5)], [(5, 6), (2, 2)]])

    def test_czech_colors(self):
        self.assertEqual(marked_color({"osmc:symbol": "yellow:white:yellow_bar"}), "#EEB000")
        self.assertEqual(marked_color({"kct_red": "major"}), "#D93432")
        self.assertEqual(marked_color({"colour": "#42FE22"}), "#42fe22")
        self.assertIsNone(marked_color({"colour": "javascript:alert()"}))

    def test_shared_ways_have_separate_offsets(self):
        ways = {7: ([(1, 1), (2, 1)], {})}
        routes = {5: ({"colour": "green"}, [7]), 8: ({"colour": "blue"}, [6, 7, 9])}
        features = list(route_features([0, 0, 3, 3], ways, routes))
        self.assertEqual([f["properties"]["offset"] for f in features], [-0.5, 0.5])


class Packages(unittest.TestCase):
    def test_missing_source_preserves_existing_file(self):
        with TemporaryDirectory() as tmp, patch.object(refresh, "PUBLIC", Path(tmp) / "public"):
            path = refresh.PUBLIC / "transport" / "prague.geojson"
            path.parent.mkdir(parents=True)
            data = '{"metadata":{"source":"https://data.pid.cz/PID_GTFS.zip"}}'
            path.write_text(data)
            with patch.object(refresh, "fetch", side_effect=TimeoutError):
                with self.assertRaises(TimeoutError):
                    refresh.transport(Path(tmp), False)
            self.assertEqual(path.read_text(), data)

    def test_older_source_rejected_before_publication(self):
        with TemporaryDirectory() as tmp, patch.object(refresh, "PUBLIC", Path(tmp) / "public"):
            path = refresh.PUBLIC / "hiking" / "prague.geojson"
            path.parent.mkdir(parents=True)
            path.write_text('{"metadata":{"source_updated_at":"2026-12-13T21:00:00Z"}}')
            staged = Path(tmp) / "hiking" / path.name
            staged.parent.mkdir()
            staged.write_text('{"metadata":{"source_updated_at":"2026-11-13T21:00:00Z"},"features":[{}]}')
            with self.assertRaisesRegex(ValueError, "older"):
                refresh.promote(Path(tmp), "hiking")
            self.assertIn("2026-12-13", path.read_text())

    def test_packaged_attribution_and_metadata(self):
        for layer in ("transport", "hiking"):
            files = sorted((PUBLIC / layer).glob("*.geojson"))
            self.assertTrue(files)
            for path in files:
                data = json.loads(path.read_text(encoding="utf-8"))
                self.assertEqual(data["metadata"]["bounding_box"], bounds(path.stem))
                self.assertTrue(data["metadata"]["license"])
                self.assertIn("ROPID" if layer == "transport" else "OpenStreetMap",
                              data["metadata"]["attribution"])
                self.assertTrue(data["features"])
                for feature in data["features"]:
                    self.assertRegex(feature["properties"]["color"], r"^#[a-fA-F0-9]{6}$")
                    if feature["geometry"]["type"] == "LineString":
                        self.assertGreaterEqual(len(feature["geometry"]["coordinates"]), 2)
