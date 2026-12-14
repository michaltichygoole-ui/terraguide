# Geographic exports

These downloads are for GIS viewers, GPS devices and trip planning. They contain selected places and any supplied track segments. The basemap and print styling belong to the separate map exports.

| File | How places are stored | Tracks and credits |
| --- | --- | --- |
| [GeoJSON](https://www.rfc-editor.org/rfc/rfc7946) | Each point has a name, description, number and optional source URL. | One LineString per input segment. The collection and each feature include attribution. |
| [GPX 1.1](https://www.topografix.com/GPX/1/1/) | Numbered waypoints use the comment field for the number and an optional link for the source. | One track with distinct segments. Credits are in the metadata description and waypoint source. |
| [KML 2.2](https://www.ogc.org/standards/kml/) | Placemarks include a name, plain-text description and ExtendedData fields for the number and optional URL. | Every track segment gets its own LineString placemark. The document description contains attribution. |

Coordinates use WGS84 decimal degrees. GeoJSON and KML store longitude before latitude. GPX uses separate latitude and longitude attributes and represents positive 180° as the equivalent negative 180°. Points retain their input order, beginning at number one. A line requires at least two supplied positions. Selecting several attractions alone does not generate a walking route.

Disconnected segments stay separate. A track crossing the antimeridian retains its original vertices, so check that your viewer wraps longitude correctly. No elevations, timestamps or arrival estimates are inferred. Some viewers hide metadata on import. Preserve the source and licence credits when sharing data.

## Browser implementation

[exchange.ts](../src/exchange.ts) returns a UTF-8 Blob. It rejects non-finite or out-of-range WGS84 coordinates and keeps only absolute HTTPS source URLs without embedded credentials. XML text is escaped and descriptions are additionally encoded for viewers that interpret KML descriptions as HTML. Applications embedding GeoJSON should display property values as plain text.

Run the offline serialization and GPX round-trip tests with `npm test -- tests/exchange.test.ts`. Importing a GPX back into TerraGuide restores its track segments. Standalone waypoints and their notes can be read by compatible external applications.
