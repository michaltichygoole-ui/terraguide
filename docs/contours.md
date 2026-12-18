# Contours in Krkonoše

The [contour layer](../src/contours.ts) covers the Krkonoše [map rectangle](../public/data/v1/regions.json). Elevations are in metres. Zooming out increases the interval from 50 m to 100 m above 15 metres per logical pixel and to 200 m above 45 metres per logical pixel. Every second contour is bolder. The map can label these lines when space permits. The same coordinates are available to vector printing. The [compact snapshot](../src/contours-krkonose.json) ships with the application and works offline.

The source is a digital **surface** model. Trees and buildings can affect its heights. Averaging and simplification can obscure ridges and small summits. Sněžka is enclosed by a 1,550 m contour even though the model's averaged grid does not reach 1,600 m. Use appropriate hiking maps and current trail conditions to plan a trip. The contour layer provides no guarantee of safe slopes, accessibility or trail status.

## Source and reuse

[Copernicus DEM GLO-30 Public](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) is available worldwide under its free licence. The current snapshot uses one [Cloud Optimized GeoTIFF from AWS Open Data](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N50_00_E015_00_DEM/Copernicus_DSM_COG_10_N50_00_E015_00_DEM.tif). The file's Last-Modified date is 9 May 2022. This is the archive date, distinct from the original observations. The GeoTIFF has WGS84 positions with sample spacing of 1.5 arcseconds east-west and 1 arcsecond north-south at this latitude. Heights reference EGM2008.

Keep the following notice with derived data and maps, as required by the provider's [licensing and citation guidelines](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM).

> produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

## Rebuilding

Run the following from the repository root with Python 3, curl and the GDAL command-line utilities. The original build used GDAL 3.10.3. To use an existing source file, pass its path as the first argument to the script.

```sh
python3 scripts/contours.py
npm test -- tests/contours.test.ts
```

The [builder](../scripts/contours.py) verifies the source SHA-256, averages the buffered area onto a 60 m grid in UTM zone 33N, derives contours every 50 m and simplifies them with a 16 m tolerance. It clips the result to the map bounds, preserving disconnected lines. Each line uses the Encoded Polyline algorithm with five decimal places. The browser decodes it into WGS84 longitude-latitude pairs. No source raster is published. Review changed checksums, provider terms and summit positions before accepting a new snapshot.

The [supplement review workflow](../.github/workflows/refresh-supplements.yml) can also build a candidate manually or on its quarterly schedule. An unexpected source hash stops generation for review. The live snapshot stays in place until the reviewed change passes the normal publication workflow.
