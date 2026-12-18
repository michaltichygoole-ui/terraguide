# Planning a visit

Open **Plan a trip** after choosing the sights on the map. Edit a sight to change its visit duration, assign a day or mark it as required. The itinerary preserves map numbers. The sequence of visits can differ from numerical order. Keep the saved project to revise the settings and recalculate after changing the selection.

Set the number of days (1–14), time and maximum walking distance per day, walking speed, daily break and buffer. The optional time for photographs applies at each stop. The start and end points apply to every non-empty day. To use a hotel, add its location as a map point and choose it as the start. **Return to start** ends at the starting point or, when unspecified, at that day's first sight. If the hotel is also in the selected sights it has a visit duration like any other stop.

## Opening hours

In **Plan a trip → Opening hours**, choose a stop and enter its opening and closing times in local time at the destination. An earlier closing time means the venue closes the next day. For weekly schedules, set a **Start date** under **Schedule, stops and accommodation**. The highlighted weekdays are the days on which the venue opens. Deselect days when it is closed. Remove the entry to clear the constraint. Places without entries have unknown hours and can be scheduled at any time.

The planner checks every visit after each insertion. It can put another visit before a late opening, wait until the venue opens, or choose another eligible day. The displayed visit time in the itinerary and PDF is the start after waiting. Waiting counts against the daily limit alongside walking, the break, the buffer and the return. The visit, including any photo time, must finish by closing. Check **Unscheduled stops** if a visit does not fit.

Each configured stop supports one recurring time interval, optionally limited to specific weekdays. The calculation uses local wall-clock minutes and does not model daylight-saving clock changes. Enter hours you have verified. TerraGuide does not fetch live admissions data, holidays, timed tickets or lunch closures. Keep the project to save these settings for the selected stops. Selecting another destination clears the entered hours.

## Interpreting the result

- Walking lines show connected paths from a regional [OpenStreetMap network](mobility.md). The paths end at nearby network vertices. A sight's representative coordinate can be inside a building or on inaccessible ground. Check entrances, barriers, opening times and actual access before setting out.
- Access to and from the network is an unverified straight-line estimate. The daily summary includes it and reports the total estimated access separately. Map lines and exported tracks contain only the network portion. Real walking distances and times may exceed the estimate.
- Without a usable graph, the app provides an approximate visiting order and straight-line distances. It draws no substitute walking line. The walking limit cannot be verified in this mode. Download the region in **My maps** while online to use its graph offline. A downloaded area has finite boundaries.
- With a graph, an unreachable connection cannot be inserted into a day. Unscheduled stops remain visible with a reason, including required stops. Try another day, a closer start, a smaller visit duration or a different selection. A day with only one visit and no transfer needs no path.
- Avoiding steps also excludes mapped rough or limited edges. Missing tags, closures, slopes, kerbs and incomplete paths can still make a route unsuitable. This option cannot certify accessibility. Only one regional graph is used per calculation.

## How the calculation works

[Trip settings](../src/trip.ts) are validated locally. A [web worker](../src/trip.worker.ts) loads the selected region's graph on demand and checks the date and dimensions against the index. The editor can reuse one decoded graph for 45 seconds. Changing region or accessibility mode discards it. Cancelling an active calculation terminates its worker. No public routing API receives the stops, preferences or itinerary.

[The router](../src/route.ts) uses a spatial grid to find a nearby vertex. For a point away from the mapped network it prefers a through component containing at least 1% of the largest weakly connected component's vertices. This reduces matches to disconnected courtyard paths. The limit is 100 m for map sights, 75 m for other anchors and nearby services and 25 m for route vertices in a detour search. The graph keeps its original topology. A nearby vertex can be on the wrong side of a wall or waterway.

Dijkstra's algorithm with an indexed binary heap computes directed shortest distances from each origin to many destinations. It stops once all reachable targets have been settled or the queue is empty. The planner stores a distance matrix and reconstructs just the accepted legs. Single-target A* would require separate searches for the many targets in each row. Neither the regional graphs nor these computations require WebAssembly or an external server.

**Nearby services** uses a single search for a point. For detours it starts from sampled track vertices, using only two-way edges to allow a return by the same paths. The estimate doubles the lowest reachable cost including access offsets. At most 3,000 vertices are sampled for long tracks. The closest point on an edge can be between samples. A geometric corridor match alone does not establish a walking connection.

## Scheduling assumptions

The planner removes duplicate IDs. Required and day-specific stops take priority. Among the remaining candidates it considers connectivity, the personalized TerraGuide Score and separation from already chosen stops when seeding separate days. It evaluates every possible insertion into eligible days, preferring short additions, balanced workloads and varied categories. The result is a deterministic heuristic. It can miss alternatives that a full combinatorial search would find.

The limit test includes all estimated transfers and the optional return. Transfer minutes are rounded up from total metres divided by the configured speed. Visit estimates range from 10 minutes for a memorial to 90 minutes for a museum or castle. The default for an unlisted category is 20 minutes. Per-stop edits take priority over category estimates. The break is allocated after the first half of the visits and the buffer remains at the end of the day. A candidate exceeding a daily budget is left out. Start times are destination-local clock times. Sight opening times, holidays, actual accessibility and terrain-dependent delays require verification.

## Checks

Run `npm test -- tests/trip.test.ts` for fixture tests. They cover shortest paths, directed edges, disconnected crossings, detours, time and distance budgets, visit durations, waiting, weekly restrictions, overnight hours, unavailable networks, project validation and cancellation. To verify the browser integration, plan three days in Rome, inspect the daily map and PDF, open nearby services and compare network and geometric distances. Repeat offline with the region downloaded and try a destination outside the packaged areas to check the fallback.
