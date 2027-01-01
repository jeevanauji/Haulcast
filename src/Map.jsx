import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, Plus, Minus, CloudSun, Play, Pause } from "lucide-react";
import { colors, levels } from "./engine.mjs";
export const lines = ["#225fec", "#8054d7", "#455873"];
export const duration = (s) =>
  Math.floor(Math.round(s / 60) / 60) + "h " + (Math.round(s / 60) % 60) + "m";
export const clock = (t) =>
  new Date(t).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
export const dateTime = (t) =>
  new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
  ", " +
  clock(t);
const coords = (p) => [p.y, p.x];
const icon = (html, w, h) =>
  L.divIcon({ html, iconSize: [w, h], className: "custom" });
export default function MapView({ trip, selected, choose, focus }) {
  const el = useRef(),
    map = useRef(),
    reset = useRef(),
    markers = useRef({});
  const [hour, setHour] = useState(0),
    [on, toggle] = useState(true),
    [play, run] = useState(false),
    [tiles, error] = useState(false);
  useEffect(() => {
    const m = (map.current = L.map(el.current, {
      zoomControl: false,
      zoomSnap: 0.1,
      attributionControl: false,
      maxZoom: 18,
      minZoom: 2,
    }));
    L.control.attribution({ prefix: false }).addTo(m);
    const base = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        maxZoom: 19,
        referrerPolicy: "strict-origin-when-cross-origin",
        attribution: "© OpenStreetMap contributors",
      }
    ).addTo(m);
    base.on("tileerror", () => error(true)).on("tileload", () => error(false));
    const observer = new ResizeObserver(() => {
      m.invalidateSize();
      reset.current?.();
    });
    observer.observe(el.current);
    return () => {
      observer.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    if (!trip) return;
    const m = map.current,
      bounds = L.latLngBounds(trip.options.flatMap((r) => r.stops.map(coords)));
    reset.current = () =>
      m.fitBounds(bounds, {
        paddingTopLeft: [48, 88],
        paddingBottomRight: [55, 175],
        animate: false,
      });
    reset.current();
    setHour(0);
    run(false);
  }, [trip]);
  useEffect(() => {
    if (!trip) return;
    const group = L.layerGroup().addTo(map.current);
    markers.current = {};
    const ordered = [...trip.options].sort(
      (a, b) => (a.id === selected) - (b.id === selected),
    );
    for (const r of ordered) {
      const active = r.id === selected,
        line = r.path.map(([x, y]) => [y, x]),
        color = lines[r.id];
      L.polyline(line, {
        weight: active ? 10 : 8,
        color: "#fff",
        opacity: 0.95,
        interactive: false,
      }).addTo(group);
      L.polyline(line, {
        weight: active ? 6 : 4,
        color,
        opacity: active ? 1 : 0.86,
      })
        .on("click", () => choose(r.id))
        .addTo(group);
      r.stops.forEach((p, i) => {
        const marker = L.circleMarker(coords(p), {
          radius: active ? 6 : 4.5,
          color: "white",
          weight: 2,
          fillColor: colors[p.risk],
          fillOpacity: 1,
        })
          .bindPopup(
            "<b>Route " +
            (r.id + 1) +
            " · Mile " +
            p.m.toFixed(1) +
            "</b><br>ETA " +
            dateTime(p.eta) +
            '<br><strong style="color:' +
            colors[p.risk] +
            '">' +
            levels[p.risk] +
            "</strong><br>Wind " +
            p.wind.toFixed(1) +
            " mph<br>Rain " +
            p.rain.toFixed(3) +
            " in/h<br>Snow " +
            p.snow.toFixed(2) +
            " in/h",
            { autoPanPaddingBottomRight: [20, 180] },
          )
          .addTo(group);
        markers.current[r.id + "-" + i] = marker;
      });
      const pos =
        r.path[Math.floor((r.path.length - 1) * (0.46 + 0.045 * r.id))],
        mid = { x: pos[0], y: pos[1] };
      const tag = L.marker(coords(mid), {
        icon: icon(
          '<div class="tag" style="--line:' +
          color +
          ";transform:translateY(" +
          (r.id === 2 ? 28 : -28) +
          'px)"><b>' +
          (r.id + 1) +
          "</b>" +
          duration(r.seconds) +
          "</div>",
          103,
          34,
        ),
        zIndexOffset: active ? 300 : 0,
      }).addTo(group);
      tag.on("click", () => choose(r.id));
    }
    const s = trip.options.find((r) => r.id === selected).stops;
    for (const [p, k] of [
      [s[0], "A"],
      [s.at(-1), "B"],
    ])
      L.marker(coords(p), {
        icon: icon('<div class="pin">' + k + "</div>", 32, 32),
        zIndexOffset: 700,
        interactive: false,
      }).addTo(group);
    return () => group.remove();
  }, [trip, selected]);
  useEffect(() => {
    if (focus) {
      const marker = markers.current[focus];
      if (marker) {
        map.current.panTo(marker.getLatLng(), { animate: false });
        marker.openPopup();
      }
    }
  }, [focus, selected]);
  useEffect(() => {
    if (!trip || !on) return;
    const m = map.current,
      c = document.createElement("canvas");
    m.getPane("mapPane").appendChild(c);
    function draw() {
      L.DomUtil.setPosition(c, m.containerPointToLayerPoint([0, 0]));
      const size = m.getSize();
      c.width = size.x;
      c.height = size.y;
      const ctx = c.getContext("2d"),
        radius = Math.min(150, Math.max(32, 2 ** m.getZoom() * 0.31));
      for (const [y, x, k] of trip.heat[hour]) {
        const p = m.latLngToContainerPoint([y, x]);
        if (
          p.x < -radius ||
          p.x > size.x + radius ||
          p.y < -radius ||
          p.y > size.y + radius
        )
          continue;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
        g.addColorStop(0, colors[k] + "cc");
        g.addColorStop(1, colors[k] + "00");
        ctx.fillStyle = g;
        ctx.fillRect(p.x - radius, p.y - radius, 2 * radius, 2 * radius);
      }
    }
    draw();
    m.on("move resize", draw);
    return () => {
      c.remove();
      m.off("move resize", draw);
    };
  }, [hour, trip, on]);
  useEffect(() => {
    if (play) {
      const t = setInterval(() => setHour((h) => (h + 1) % 49), 550);
      return () => clearInterval(t);
    }
  }, [play]);
  return (
    <main>
      <div id="map" ref={el} />
      <div className="legend float">
        {levels.map((s, i) => (
          <span key={s}>
            <i style={{ background: colors[i] }} />
            {s}
          </span>
        ))}
      </div>
      <div className="controls float">
        {[
          [Plus, () => map.current.zoomIn(), "Zoom in"],
          [Minus, () => map.current.zoomOut(), "Zoom out"],
          [Crosshair, () => reset.current?.(), "Fit routes"],
        ].map(([Icon, fn, name]) => (
          <button key={name} title={name} onClick={fn}>
            <Icon size={19} />
          </button>
        ))}
      </div>
      {tiles && (
        <small className="tileError float">Some map tiles unavailable</small>
      )}
      {trip && (
        <div className="forecast float">
          <div className="row">
            <CloudSun size={21} color="#2363df" />
            <b>Weather forecast</b>
            <span className="spacer" />
            <span className="heatlabel">Risk heatmap</span>
            <button
              aria-label="Risk heatmap"
              role="switch"
              aria-checked={on}
              className={"switch " + (on ? "on" : "")}
              onClick={() => {
                toggle(!on);
                run(false);
              }}
            />
          </div>
          {on && (
            <>
              <div className="row time">
                <button
                  aria-label={play ? "Pause" : "Play forecast"}
                  className="play"
                  onClick={() => run(!play)}
                >
                  {play ? (
                    <Pause size={16} />
                  ) : (
                    <Play size={16} fill="currentColor" />
                  )}
                </button>
                <div className="track">
                  <input
                    aria-label="Hours after departure"
                    type="range"
                    min="0"
                    max="48"
                    value={hour}
                    onChange={(e) => {
                      run(false);
                      setHour(+e.target.value);
                    }}
                    style={{ "--fill": (hour / 48) * 100 + "%" }}
                  />
                  <div className="ticks">
                    {[0, 12, 24, 36, 48].map((h) => (
                      <span key={h}>+{h}h</span>
                    ))}
                  </div>
                </div>
                <b className="stamp">
                  +{hour}h<br />
                  {dateTime(trip.start + hour * 36e5)}
                </b>
              </div>
              <small>
                Heat shows risk at the selected hour. Dots show risk at arrival.
              </small>
            </>
          )}
        </div>
      )}
    </main>
  );
}
