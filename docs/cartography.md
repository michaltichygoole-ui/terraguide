# Reading a TerraGuide map

## Markers and services

The number in a circle refers to the same entry in the places list, itinerary and guide. A broken white outline marks a local suggestion added below the selected score threshold. A short leader line connects a displaced marker to its recorded location. The marker may move slightly as the scale changes. Its coordinates stay fixed.

Rounded squares are practical services. Tap a symbol for its source and available attributes. A highlighted outline identifies a pinned or currently selected service. The [vector glyphs](../src/symbols.ts) are shared with the print key.

| Symbol | Meaning |
| --- | --- |
| WC | Toilet. Check access, hours and fees before visiting. |
| WC with wheelchair | The data explicitly records wheelchair access for the toilet. |
| Bench, picnic table, shelter | Different kinds of rest stop |
| Plain drop | Mapped as drinking water |
| Drop with question mark | Potability unknown |
| Drop with exclamation mark | Conditional use |
| Slashed drop | Recorded as non-potable |
| Cross | Pharmacy or medical facility |
| M, bus, signpost | Metro, general public transport, hiking guidepost |

Water tags describe the available source record. Conditions on site may change. Services without dedicated pictograms use the information symbol. A service can be missing from the rendered map because another object occupies its space. Check the nearby results or zoom in. Coverage varies by region.

## Daily routes

Only routed itinerary segments are drawn. A day with estimated distances alone has no connecting line. Selecting a day highlights its numbers and isolates its walking segments. The first seven days have different colors. The second week reuses these colors with a dashed line. The monochrome map uses grayscale strokes, and symbols retain their shape when printed without color. Imported GPX tracks stay separate.

## Layout rules

[The renderer](../src/draw.ts) lays out symbols in logical units. The print composer supplies 4.55 units per millimetre of the available frame. DPI changes the raster resolution. The logical frame, marker radii and label sizes determine placement.

1. Reserve the scale bar and, on screen, the actual areas occupied by the map controls and search field.
2. Prioritize selected and pinned sites, then other numbered sites. Try the true location first, then a bounded ring search for a clear position. Reserve pinned services before adding landmark illustrations.
3. Measure the final text in its drawing font, including spacing. Try a manual offset and alternative positions on all sides. For a long name try a balanced pair of lines at word boundaries. When there is no space for a readable label, retain its number and refer to the index.
4. Place other services with a separate spacing rule driven by ground resolution, category and density. A senior profile favors benches and a family profile favors play areas among the visible layers. Add streets and other contextual names last.

[The spatial index](../src/cartography.ts) checks occupied rectangles in a grid of 56-unit cells. The layout uses conservative rectangles even for angled labels. In a very dense area some symbols may be suppressed, especially with large text or a small screen. Zoom in, choose a larger paper size, or include the detail page to inspect a crowded cluster. The list retains original numbers. Long names without suitable word breaks stay in the list when there is no space on the map.

Run `npm test -- tests/cartography.test.ts` for collision, wrapping, contrast and symbol tests.
