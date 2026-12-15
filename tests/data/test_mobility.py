"""Small offline fixtures for the OSM service and network packer."""
import unittest

from scripts.mobility.build import graph
from scripts.mobility.features import allows, service_records, walk_flags
from scripts.mobility.validate import check_graph, check_services


def records(**kw):
    return list(service_records("n42", (14.4, 50.1), kw))


class ServiceTests(unittest.TestCase):
    def test_customer_wc_has_independent_access_fee_and_hours(self):
        cafe, wc = records(amenity="cafe", opening_hours="24/7", fee="no",
                           wheelchair="yes", toilets="yes", **{"toilets:access": "customers"})
        self.assertEqual(cafe["kind"], "cafe")
        self.assertEqual(wc["kind"], "toilets")
        self.assertNotEqual(cafe["id"], wc["id"])
        self.assertEqual(wc["tags"]["toilets:access"], "customers")
        self.assertFalse({"fee", "wheelchair", "opening_hours"} & wc["tags"].keys())
        self.assertNotIn("access", wc["tags"])

    def test_explicit_and_unknown_toilet_attributes(self):
        wc, = records(amenity="toilets", fee="yes", charge="20 CZK", changing_table="yes")
        self.assertEqual(wc["tags"]["charge"], "20 CZK")
        self.assertNotIn("wheelchair", wc["tags"])
        self.assertNotIn("opening_hours", wc["tags"])

    def test_private_or_prohibited_access(self):
        self.assertEqual(records(amenity="toilets", access="private"), [])
        self.assertEqual(records(amenity="toilets", **{"toilets:access": "no"}), [])
        self.assertEqual(records(amenity="bench", access="no"), [])

    def test_water_and_rest_area(self):
        spring, = records(natural="spring")
        self.assertEqual(spring["kind"], "spring")
        self.assertNotIn("drinking_water", spring["tags"])
        tap, = records(man_made="water_tap", drinking_water="no")
        self.assertEqual(tap["tags"]["drinking_water"], "no")
        shelter, water = records(amenity="shelter", drinking_water="yes")
        self.assertEqual((shelter["kind"], water["kind"]), ("shelter", "drinking_water"))
        bench, = records(amenity="bench", backrest="yes", covered="yes", seats="3", phone="123")
        self.assertEqual(bench["tags"], {"backrest": "yes", "covered": "yes", "seats": "3"})

    def test_validation_rejects_repeated_ids(self):
        bench, = records(amenity="bench")
        with self.assertRaisesRegex(ValueError, "service ID"):
            check_services(dict(services=[bench, bench]), dict(
                bounding_box=[14, 50, 15, 51], services=2, counts={"bench": 2}))


class NetworkTests(unittest.TestCase):
    def test_pedestrian_access(self):
        for tags in [{"highway": "motorway"}, {"highway": "footway", "access": "private"},
                     {"highway": "residential", "foot": "no"}, {"highway": "track", "ford": "yes"},
                     {"highway": "path", "foot:conditional": "no @ (winter)"}]:
            self.assertIsNone(walk_flags(tags))
        self.assertFalse(allows({"barrier": "gate", "locked": "yes", "foot": "yes"}))
        self.assertTrue(allows({"barrier": "gate", "foot": "yes"}))

    def test_one_way_and_limited_access_flags(self):
        self.assertEqual(walk_flags({"highway": "residential", "oneway": "yes"}), (0, False))
        self.assertEqual(walk_flags({"highway": "steps", "oneway:foot": "-1"}), (3, True))
        self.assertEqual(walk_flags({"highway": "path", "surface": "sand"}), (4, False))
        self.assertEqual(walk_flags({"highway": "path", "incline": "8%"}), (4, False))

    def test_no_intersection_at_coincident_but_distinct_nodes(self):
        paths = {
            1: ([(12, (14, 50)), (13, (14.001, 50))], (0, False)),
            2: ([(30, (14, 50)), (31, (14, 50.001))], (0, False)),
        }
        nodes, edges = graph(paths, set(), set())
        self.assertEqual(len(nodes), 4)
        self.assertFalse(set(edges[0][:2]) & set(edges[1][:2]))
        info = dict(nodes=4, edges=2, bounding_box=[14, 50, 15, 51])
        check_graph(dict(nodes=nodes, edges=edges), info)
        with self.assertRaisesRegex(ValueError, "edge length"):
            check_graph(dict(nodes=nodes, edges=[(0, 1, 200, 0), edges[1]]), info)

    def test_gaps_and_blocked_nodes_split_segments(self):
        chain = [(1, (14, 50)), (2, (14, 50.001)), None, (4, (14, 50.003)), (5, (14, 50.004))]
        nodes, edges = graph({2: (chain, (1, True))}, {5}, {1})
        self.assertEqual(len(edges), 1)
        i, j, _, flags = edges[0]
        self.assertEqual((nodes[i], nodes[j]), (chain[1][1], chain[0][1]))
        self.assertEqual(flags, 5)
