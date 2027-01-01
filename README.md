# Haulcast

React, Leaflet and Django for comparing driving routes against forecast conditions. Planning prototype only. OSRM driving directions do not check vehicle dimensions, truck restrictions, hazardous cargo, bridge limits or hours of service. Check endpoints and proposed detours before use. No live traffic, rest periods or road closures are modeled.

## Run the full application

With Docker, from the directory containing Dockerfile:

```sh
docker build -t haulcast .
docker run --rm -p 8000:8000 haulcast
```

Open http://localhost:8000. For deployment supply ALLOWED_HOSTS (comma-separated hostnames), SECRET_KEY (random private value), and optionally PORT (default 8000). Use HTTPS and put rate limiting in front of the public API. No database or migrations are needed.

Without Docker use Node 22.12+ and Python 3.12. In a virtual environment:

```sh
npm ci
npm run build
python -m pip install -r requirements.txt
npm test
python -m unittest
```

Start the local development server:
```sh
python server.py
```

Rebuild after changing React code. The Django entry point serves the compiled application and switches on same-origin GET /api/geo, /api/route and /api/weather. The statically hosted build uses the same UI and scoring engine with direct browser provider requests. Django caches successful API responses per process for 10 minutes. Do not commit secrets.

## Quick demo

1. Open Load sample to see Chicago to Detroit with cached OSRM roads and synthetic weather. Default load is 32,000 lb. At 25 mi spacing the northern option has 13 checkpoints including both endpoints.
2. Select a card, open Risk breakdown, and select a row to locate it. Toggle the heatmap, play the forecast or drag to hour 48. The dots remain tied to arrival times.
3. Set a future device-local departure within 12 days and choose Compare live routes. Enter city and state, an address, or latitude, longitude. Verify the first geocoder match on the map. Changing fields requires a new comparison. Errors leave previous results visible.
4. For a different sample spacing or load, change the inputs and choose Load sample. This resets the endpoints.

## Method

- Photon geocodes names. OSRM requests two alternatives plus the primary route. If needed the planner tries offset waypoints and filters similar distances and large detours. It can return fewer than three distinct roads. Waypoints can create local detours. This is intended for regional trips away from the international date line.
- src/engine.mjs accumulates segment distances and durations, enforcing a 65 mph speed ceiling per segment. Coordinates and time are interpolated at 10, 25 or 50 miles using cumulative distance. The last partial interval ends at the destination.
- Open-Meteo data uses UTC timestamps. The first hourly timestamp at or after ETA represents the ending precipitation hour. Wind uses the same hourly sample at 10 m. Rain includes showers. Snow is snowfall depth. No extrapolation beyond the returned horizon. The entire trip and 48-hour slider must fit the supported window. Missing readings stop comparison.
- Severity is the maximum of wind, rain and snow. Wind levels start at 25, 35, 45 and 55 mph. Rain transitions at 0.10, 0.25, 0.50 and strictly above 1.00 in/h. Snow transitions at 0.5, 1, 2 and strictly above 3 in/h. Wind ≥45 mph above 30,000 lb blocks travel. Wind ≥35 mph above 40,000 lb is at least Severe.
- Each checkpoint receives half of each adjacent interval. Miles by level sum to total route distance. Any No Travel reading excludes a route. Eligible routes sort lexicographically by Severe miles, High miles, distance-weighted mean of levels 0–4, then seconds. No eligible route means no recommendation.
- src/data.mjs batches up to 40 locations per request, deduplicates coordinates, and computes 49 frames including departure. Extra samples approximately 19 miles north and south every 50 route miles extend coverage. The canvas draws a smoothed illustration of ordinal risk. Blended colors are approximate. It is not weather radar. Inspect the numeric readings for decisions. More than 1,200 corridor points requires splitting the trip.
- src/Map.jsx draws polylines, checkpoint popups and the movable overlay. Timeline playback reuses data without fetching or rebuilding road geometry.

## Providers and privacy

The sample uses saved [OSRM](https://project-osrm.org/) route geometry derived from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL. Map tiles require internet. Live mode sends location queries to [Photon](https://photon.komoot.io/), coordinates to [OSRM](https://project-osrm.org/docs/v5.24.0/api/), and forecast locations and dates to [Open-Meteo](https://open-meteo.com/en/docs). Weight stays in the browser. Public endpoints can throttle or change availability. Review usage terms and use dedicated services for commercial or high-volume operation. Tests use fixtures and mocks.

## GitHub handoff

From an extracted copy, with Git and an authenticated GitHub CLI, create a new private repository:

```sh
git init -b main
git add .
git commit -m "Build Haulcast route planner"
gh repo create haulcast --private --source=. --remote=origin --push
```
