import test from "node:test";
import assert from "node:assert/strict";
import {
  rate,
  road,
  sample,
  assess,
  compare,
  forecast,
} from "./src/engine.mjs";
import { plan } from "./src/data.mjs";
const dry = { wind: 0, rain: 0, snow: 0 };
for (const [key, values] of Object.entries({
  wind: [24.99, 25, 35, 45, 55],
  rain: [0.099, 0.1, 0.25, 0.5, 1.001],
  snow: [0.499, 0.5, 1, 2, 3.001],
}))
  test(key + " thresholds", () =>
    values.forEach((value, i) =>
      assert.equal(rate({ ...dry, [key]: value }, 0), i),
    ),
  );
test("strict load and precipitation limits", () => {
  for (const [wind, load, expected] of [
    [35, 40000, 2],
    [35, 40001, 3],
    [45, 30000, 3],
    [45, 30001, 4],
    [55, 0, 4],
  ])
    assert.equal(rate({ ...dry, wind }, load), expected);
  assert.equal(rate({ wind: 10, rain: 1, snow: 3 }, 45000), 3);
  assert.throws(() => rate({ ...dry, rain: null }, 5));
});
test("timed geometry, speed cap and final partial interval", () => {
  const path = road({
    geometry: {
      coordinates: [
        [0, 0],
        [1, 1],
        [2, 2],
      ],
    },
    legs: [
      { annotation: { distance: [16093.44, 19312.128], duration: [1200, 60] } },
    ],
  });
  const pts = sample(path, 10, 0);
  assert.equal(pts.length, 4);
  assert.equal(pts[1].eta, 1200000);
  assert.ok(Math.abs(pts[2].eta - 1200000 - 36000000 / 65) < 0.01);
  const r = assess(
    path,
    pts,
    0,
    (p) => ({ ...dry, wind: p.m > 21 ? 55 : 0 }),
    0,
  );
  assert.ok(Math.abs(r.miles[4] - 1) < 1e-6);
  assert.equal(r.peak, 4);
});
test("hour ending at or after ETA, coverage, showers", () => {
  const h = {
    time: [0, 3600],
    rain: [0, 0.1],
    showers: [0, 0.2],
    snowfall: [0, 1],
    wind_speed_10m: [0, 40],
  };
  assert.equal(forecast(h, 1).wind, 40);
  assert.equal(forecast(h, 3600000).snow, 1);
  assert.throws(() => forecast(h, 3600001));
});
test("eligibility then severe, high, average and time", () => {
  const row = (peak, severe, high, average, seconds) => ({
    peak,
    miles: [0, 0, high, severe],
    average,
    seconds,
  });
  const order = [
    row(2, 0, 3, 0.5, 100),
    row(2, 0, 3, 0.5, 101),
    row(2, 0, 3, 0.6, 90),
    row(2, 0, 4, 0.3, 80),
    row(3, 1, 0, 0.1, 70),
    row(4, 0, 0, 0.01, 30),
  ];
  assert.deepEqual([...order].reverse().sort(compare), order);
});
for (const step of [10, 25, 50])
  test("sample at " + step + " miles", async () => {
    const t = await plan(
      { date: "2026-12-31T12:00Z", load: "32000", step },
      true,
    );
    assert.equal(t.options.length, 3);
    assert.equal(t.heat.length, 49);
    for (const r of t.options) {
      assert.equal(r.stops[1].m, step);
      assert.equal(r.stops.at(-1).m, r.distance);
      assert.ok(Math.abs(r.miles.reduce((a, b) => a + b) - r.distance) < 1e-6);
    }
  });
