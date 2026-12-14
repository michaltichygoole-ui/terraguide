"""Small, contiguous Web Mercator XYZ packages. Coordinates are always longitude, latitude."""
from math import asinh, atan, cos, degrees, floor, pi, radians, sinh, tan


def tile_xy(lon, lat, z):
    n = 2 ** z
    return ((lon + 180) * n / 360, (1 - asinh(tan(radians(lat))) / pi) * n / 2)


def tile_lonlat(x, y, z):
    n = 2 ** z
    return (x * 360 / n - 180, degrees(atan(sinh(pi * (1 - y * 2 / n)))))


def area_bounds(area):
    lon, lat = area["center"]
    z = area["z"]
    h = degrees(area["radius_km"] / 6371.0088)
    if not (isinstance(z, int) and 0 < h < 90 and abs(lat) + h <= 85.05112878 and 0 <= z <= 14):
        raise ValueError(f'Unsupported latitude, zoom or radius in {area["id"]}')
    w = h / cos(radians(abs(lat) + h))
    if abs(lon) + w > 180:
        raise ValueError("Split areas at the antimeridian before packaging")
    x0, y0 = map(floor, tile_xy(lon - w, lat + h, z))
    x1, y1 = map(floor, tile_xy(lon + w, lat - h, z))
    west, north = tile_lonlat(x0, y0, z)
    east, south = tile_lonlat(x1 + 1, y1 + 1, z)
    return [x0, y0, x1, y1], [round(c, 8) for c in (west, south, east, north)]


def tile_paths(area):
    (x0, y0, x1, y1), _ = area_bounds(area)
    if (x1 - x0 + 1) * (y1 - y0 + 1) > 100:
        raise ValueError(f'Large package for {area["id"]}, reduce radius or zoom')
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            yield f'tiles/{area["z"]}/{x}/{y}.pbf', (area["z"], x, y)
