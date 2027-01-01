import {
  road,
  sample,
  assess,
  compare,
  forecast,
  simulated,
  rate,
} from "./engine.mjs";
import demo from "./demo.json" with { type: "json" };
const hosts = {
  geo: "https://photon.komoot.io/api/",
  route: "https://router.project-osrm.org/route/v1/driving/",
  weather: "https://api.open-meteo.com/v1/forecast",
};
async function get(type, params, path = "") {
  const url = window.django
    ? "/api/" + type + "?" + new URLSearchParams({ ...params, path })
    : hosts[type] + path + "?" + new URLSearchParams(params);
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw Error();
    return await r.json();
  } catch {
    throw Error(
      type + " service unavailable. Retry later or use the sample trip.",
    );
  }
}
async function locate(q) {
  if (/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(q))
    return q.split(",").map(Number).reverse();
  const a = (await get("geo", { q, limit: 1 })).features[0];
  if (!a)
    throw Error(
      "Location not found. Include city and state or latitude, longitude.",
    );
  return a.geometry.coordinates;
}
async function routes(a, b) {
  const request = async (points) =>
    (
      await get(
        "route",
        {
          overview: "full",
          geometries: "geojson",
          annotations: "distance,duration",
          alternatives: 2,
        },
        points.map((p) => p.map((x) => x.toFixed(6)).join(",")).join(";"),
      )
    ).routes || [];
  const list = await request([a, b]);
  if (!list.length || !list[0].distance) throw Error("No road route found.");
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  for (const sign of [-1, 1, -1.55, 1.55]) {
    if (list.length >= 3) break;
    const via = [
      (a[0] + b[0]) / 2 - sign * dy * 0.18,
      (a[1] + b[1]) / 2 + sign * dx * 0.12,
    ];
    try {
      const [r] = await request([a, via, b]);
      if (
        r &&
        r.distance < 1.7 * list[0].distance &&
        list.every(
          (s) => Math.abs(s.distance - r.distance) > s.distance * 0.005,
        )
      )
        list.push(r);
    } catch {
      /* A via point may be unreachable. Keep the usable options. */
    }
  }
  return list.slice(0, 3).map(road);
}
const key = (p) => p.y.toFixed(4) + "," + p.x.toFixed(4);
async function fetchWeather(points, start, end) {
  const data = new Map(),
    unique = [...new Map(points.map((p) => [key(p), p])).values()];
  const day = (t) => new Date(t).toISOString().slice(0, 10);
  for (let i = 0; i < unique.length; i += 40) {
    const group = unique.slice(i, i + 40);
    const r = await get("weather", {
      latitude: group.map((p) => p.y.toFixed(4)).join(","),
      longitude: group.map((p) => p.x.toFixed(4)).join(","),
      hourly: "wind_speed_10m,rain,showers,snowfall",
      timeformat: "unixtime",
      precipitation_unit: "inch",
      wind_speed_unit: "mph",
      start_date: day(start),
      end_date: day(end + 36e5),
    });
    group.forEach((p, j) =>
      data.set(key(p), (Array.isArray(r) ? r[j] : r)?.hourly),
    );
  }
  return (p, t) => forecast(data.get(key(p)), t);
}
export async function plan(form, demoMode) {
  const start = Date.parse(form.date),
    load = +form.load;
  if (!Number.isFinite(start) || !form.load || load < 0)
    throw Error("Check departure and weight.");
  if (
    !demoMode &&
    (start < Date.now() - 60000 || start > Date.now() + 12 * 864e5)
  )
    throw Error("Choose a future departure within 12 days.");
  if (
    !demoMode &&
    (!form.from.trim() ||
      !form.to.trim() ||
      form.from.trim().toLowerCase() === form.to.trim().toLowerCase())
  )
    throw Error("Choose two different locations.");
  const paths = demoMode
    ? demo
    : await routes(
        await locate(form.from.trim()),
        await locate(form.to.trim()),
      );
  const groups = paths.map((path) => sample(path, +form.step, start));
  const end = Math.max(start + 48 * 36e5, ...groups.map((g) => g.at(-1).eta));
  if (!demoMode && end > Date.now() + 14 * 864e5)
    throw Error("Trip exceeds forecast range.");
  const corridor = groups.flatMap((g) =>
    g.flatMap((p, i) =>
      i % Math.ceil(50 / form.step)
        ? [p]
        : [p, { ...p, y: p.y + 0.28 }, { ...p, y: p.y - 0.28 }],
    ),
  );
  if (!demoMode && corridor.length > 1200)
    throw Error(
      "Too many forecast points. Increase spacing or shorten the trip.",
    );
  const weather = demoMode
    ? (p, t) => simulated(p, t, start)
    : await fetchWeather(corridor, start, end);
  const options = paths
    .map((path, i) => assess(path, groups[i], load, weather, i))
    .sort(compare);
  const heat = Array.from({ length: 49 }, (_, h) =>
    corridor.map((p) => [p.y, p.x, rate(weather(p, start + h * 36e5), load)]),
  );
  return { options, heat, start, load, demoMode, form };
}
