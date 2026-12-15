"""OSM tag rules shared by the supplementary service and walking layers."""
from math import cos, radians, hypot

TAGS = {
    "amenity": set("toilets bench drinking_water waste_basket shelter shower atm bank bureau_de_change pharmacy hospital clinic parking charging_station bicycle_parking bicycle_rental library post_office luggage_locker fountain restaurant cafe".split()),
    "shop": {"supermarket", "convenience", "bakery"},
    "leisure": {"picnic_table", "playground", "bathing_place"},
    "tourism": {"picnic_site", "viewpoint", "information"},
    "natural": {"beach", "spring"},
    "man_made": {"water_tap"},
    "highway": {"steps", "elevator", "crossing"},
    "healthcare": {"hospital", "clinic", "pharmacy"},
}
WATER = {"drinking_water", "fountain", "water_tap", "spring"}
PRIVATE = {"private", "no", "permit", "employees", "residents", "staff", "military", "delivery"}
PUBLIC = {"yes", "public", "permissive", "designated", "official"}
WC_KEYS = set("access wheelchair fee charge opening_hours changing_table male female unisex operator drinking_water indoor level".split())
PRESERVE = set("access covered seats backrest armrest material shelter_type wheelchair opening_hours drinking_water drinking_water:conditional".split())
WALK = set("footway pedestrian path steps living_street residential unclassified service track tertiary tertiary_link".split())
KEYS = set(TAGS) | {"public_transport", "railway", "toilets", "drinking_water",
                    "barrier", "foot", "access", "foot:conditional", "access:conditional", "locked", "ford"}


def service_records(key, pos, tags):
    """One typed record per amenity, including secondary WCs and drinking water."""
    if tags.get("access") in PRIVATE or tags.get("disused") == "yes" or tags.get("construction") == "yes":
        return
    primary = next((tags[k] for k, values in TAGS.items() if tags.get(k) in values), None)
    if primary == "information" and tags.get("information") == "guidepost":
        primary = "guidepost"
    if not primary and (tags.get("public_transport") in {"station", "platform"}
                        or tags.get("highway") == "bus_stop"
                        or tags.get("railway") in {"station", "halt", "tram_stop", "subway_entrance"}):
        primary = "stop"
    if not primary and tags.get("amenity") == "locker" and tags.get("locker") == "luggage":
        primary = "luggage_locker"
    variants = []
    if primary:
        variants.append((key, primary))
    if primary not in WATER and tags.get("drinking_water") in {"yes", "conditional"}:
        variants.append((key + "water", "drinking_water"))
    if primary != "toilets" and tags.get("toilets") == "yes":
        variants.append((key + "wc", "toilets"))
    for uid, kind in variants:
        if kind == "toilets":
            if tags.get("toilets:access") in PRIVATE:
                continue
            # A restaurant's fee, accessibility or hours need not apply to its toilet.
            keep = {"access", "amenity", "toilets"} | {"toilets:" + k for k in WC_KEYS}
            if primary == "toilets":
                keep |= WC_KEYS
        else:
            keep = PRESERVE
        attrs = {k: v for k, v in tags.items() if k in keep}
        record = dict(id=uid, kind=kind, lon=pos[0], lat=pos[1], tags=attrs)
        if tags.get("name"):
            record["name"] = tags["name"]
        yield record


def allows(tags):
    if (tags.get("locked") == "yes" or tags.get("ford") == "yes"
            or "foot:conditional" in tags or "access:conditional" in tags):
        return False
    if "foot" in tags:
        return tags["foot"] in PUBLIC
    if tags.get("barrier") not in (None, "no", "bollard", "kerb", "entrance", "cycle_barrier"):
        return False
    return tags.get("access", "yes") in PUBLIC


def limited(tags):
    if (tags.get("wheelchair") in {"limited", "no"}
            or tags.get("surface") in {"sand", "mud", "rock", "gravel", "ground", "cobblestone", "unpaved", "dirt"}
            or tags.get("smoothness") in {"bad", "very_bad", "horrible", "very_horrible"}
            or tags.get("barrier") in {"kerb", "cycle_barrier", "stile", "turnstile", "kissing_gate"}):
        return True
    incline = tags.get("incline", "0%")
    try:
        return not incline.endswith("%") or abs(float(incline[:-1])) > 6
    except ValueError:
        return True


def walk_flags(tags):
    road = tags.get("highway")
    if road not in WALK and not (road in {"primary", "secondary", "cycleway", "bridleway"}
                                and tags.get("foot") in PUBLIC):
        return None
    if (not allows(tags) or tags.get("area") == "yes" or tags.get("indoor") == "yes"
            or tags.get("sidewalk") == "separate" or tags.get("motorroad") == "yes"
            or tags.get("service") == "driveway" or tags.get("smoothness") == "impassable"
            or tags.get("sac_scale") not in (None, "hiking") or tags.get("construction")
            or tags.get("opening_hours", "24/7") != "24/7"):
        return None
    # Motor vehicle oneway alone does not determine the pedestrian direction.
    oneway = tags.get("oneway:foot", tags.get("foot:oneway", "no"))
    if oneway not in {"yes", "1", "true", "-1", "no", "false", "0"}:
        return None
    forward = oneway != "-1" and tags.get("foot:forward") not in PRIVATE
    backward = oneway not in {"yes", "1", "true"} and tags.get("foot:backward") not in PRIVATE
    if not forward and not backward:
        return None
    mask = int(not (forward and backward))
    if road == "steps":
        mask |= 2
    if limited(tags):
        mask |= 4
    return mask, not forward


def metres(a, b):
    """Local equirectangular distance for a single short segment."""
    return round(111195.08 * hypot((a[0] - b[0]) * cos(radians((a[1] + b[1]) / 2)), a[1] - b[1]), 2)


def center(points):
    """Choose a surveyed vertex nearest the mean. Do not invent an entrance."""
    x = sum(p[0] for p in points) / len(points)
    y = sum(p[1] for p in points) / len(points)
    return min(points, key=lambda p: metres((x, y), p))
