export const levels = ["Low", "Moderate", "High", "Severe", "No Travel"];
export const colors = ["#079b75", "#edb113", "#f07a23", "#e13b49", "#7d2b99"];
export function rate({ wind, rain, snow }, load) {
  if (![wind, rain, snow, load].every((x) => Number.isFinite(x) && x >= 0))
    throw Error("Incomplete forecast. No recommendation available.");
  if (wind >= 55 || (wind >= 45 && load > 30000) || rain > 1 || snow > 3)
    return 4;
  if (wind >= 45 || (wind >= 35 && load > 40000) || rain >= 0.5 || snow >= 2)
    return 3;
  if (wind >= 35 || rain >= 0.25 || snow >= 1) return 2;
  return wind >= 25 || rain >= 0.1 || snow >= 0.5 ? 1 : 0;
}
export function road(r) {
  const a = r.geometry.coordinates,
    path = [a[0].concat(0, 0)];
  let i = 0,
    d = 0,
    t = 0;
  for (const { annotation: v } of r.legs)
    v.distance.forEach((m, j) => {
      const miles = m / 1609.344;
      d += miles;
      t += Math.max(v.duration[j], (miles * 3600) / 65);
      path.push([...a[++i], d, t]);
    });
  if (i !== a.length - 1 || !Number.isFinite(t) || !d)
    throw Error("Invalid route geometry");
  return path;
}
export function sample(path, step, start) {
  const result = [],
    end = path.at(-1)[2];
  let j = 1;
  for (let m = 0; ; m = Math.min(end, m + step)) {
    while (path[j][2] < m) j++;
    const a = path[j - 1],
      b = path[j],
      f = (m - a[2]) / (b[2] - a[2] || 1);
    const mix = (k) => a[k] + (b[k] - a[k]) * f;
    result.push({ x: mix(0), y: mix(1), m, eta: start + 1000 * mix(3) });
    if (m === end) return result;
  }
}
export function assess(path, points, load, weather, id) {
  const miles = [0, 0, 0, 0, 0],
    distance = path.at(-1)[2];
  const stops = points.map((p, i) => {
    const w = weather(p, p.eta),
      risk = rate(w, load);
    // Each checkpoint represents the road up to the midpoint on either side.
    miles[risk] += ((points[i + 1]?.m ?? p.m) - (points[i - 1]?.m ?? p.m)) / 2;
    return { ...p, ...w, risk };
  });
  const average = miles.reduce((s, m, k) => s + m * k, 0) / distance;
  return {
    path,
    id,
    stops,
    distance,
    miles,
    average,
    seconds: path.at(-1)[3],
    peak: Math.max(...stops.map((p) => p.risk)),
  };
}
export function compare(a, b) {
  return (
    Number(a.peak === 4) - Number(b.peak === 4) ||
    a.miles[3] - b.miles[3] ||
    a.miles[2] - b.miles[2] ||
    a.average - b.average ||
    a.seconds - b.seconds
  );
}
export function forecast(h, time) {
  const i = Math.ceil((time / 1000 - h.time[0]) / 3600);
  if (i < 0 || i >= h.time.length)
    throw Error("Trip extends beyond forecast coverage.");
  const { rain, showers, snowfall, wind_speed_10m: wind } = h;
  return {
    wind: wind[i],
    rain:
      Number.isFinite(rain[i]) && Number.isFinite(showers[i])
        ? rain[i] + showers[i]
        : null,
    snow: snowfall[i],
  };
}
export function simulated(p, time, start) {
  const h = (time - start) / 36e5;
  const storm = (x, y) =>
    Math.exp(-((p.x - x - h * 0.065) ** 2 + (p.y - y) ** 2) * 3);
  return {
    wind: Math.round(
      14 +
        10 * (1 + Math.sin(p.x * 3 + h * 0.2)) * 0.6 +
        23 * storm(-85.6, 41.52) +
        27 * storm(-84.8, 41.04),
    ),
    rain: 0.38 * storm(-84.1, 41.65) + 0.17 * storm(-86.1, 42.36),
    snow: 0,
  };
}
