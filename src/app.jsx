import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Truck,
  Route,
  ArrowDownUp,
  Navigation,
  ShieldCheck,
  Info,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import MapView, { duration, dateTime, lines } from "./Map";
import { plan } from "./data.mjs";
import { colors, levels } from "./engine.mjs";
import "@fontsource-variable/inter";
import "./style.css";
const initial = () => {
  const d = new Date(Date.now() + 7200000);
  d.setMinutes(0, 0, 0);
  return {
    date: new Date(+d - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16),
    from: "Chicago, IL",
    to: "Detroit, MI",
    step: 25,
    load: "32000",
  };
};
const riskSummary = (r) => {
  const parts = [
    [4, "No Travel"],
    [3, "Severe"],
    [2, "High"],
  ]
    .filter(([risk]) => r.miles[risk] > 0)
    .map(([risk, label]) => `${r.miles[risk].toFixed(1)} mi ${label}`);
  return parts.join(" · ") || "No High, Severe or No Travel miles";
};
function App() {
  const [form, set] = useState(initial),
    [sidebarOpen, setSidebarOpen] = useState(true),
    [trip, save] = useState(),
    [selected, choose] = useState(0),
    [busy, loading] = useState(false),
    [error, warn] = useState(""),
    [modal, open] = useState(""),
    [focus, point] = useState(null);
  const field = (k) => ({
    value: form[k],
    onChange: (e) => set({ ...form, [k]: e.target.value }),
    required: true,
  });
  async function search(sample = false) {
    loading(true);
    warn("");
    try {
      const f = sample
        ? {
            ...initial(),
            date: form.date || initial().date,
            step: form.step,
            load: form.load || "32000",
          }
        : form;
      if (sample) set(f);
      const t = await plan(f, sample);
      save(t);
      choose(t.options[0].id);
      point(null);
    } catch (e) {
      warn(e.message);
    } finally {
      loading(false);
    }
  }
  useEffect(() => {
    search(true);
  }, []);
  const active = trip?.options.find((r) => r.id === selected);
  const stale = trip && Object.keys(form).some((k) => trip.form[k] !== form[k]);
  const view = (id) => {
    point(null);
    choose(id);
  };
  return (
    <>
      <header>
        <div className="brand">
          Haul<span>cast</span>
        </div>
        <div className="divider" />
        <Route size={17} />
        Route planner
        <span className="spacer" />
        <button onClick={() => open("info")}>
          <Info size={17} />
          Risk guide
        </button>
      </header>
      <section className={sidebarOpen ? "panel-open" : "panel-closed"}>
        <button
          type="button"
          className="sidebar-toggle"
          aria-expanded={sidebarOpen}
          aria-controls="trip-sidebar"
          aria-label={sidebarOpen ? "Close trip panel" : "Open trip panel"}
          onClick={() => setSidebarOpen(!sidebarOpen)}
        >
          <span className="desktop-icon">
            {sidebarOpen ? (
              <ChevronLeft size={20} />
            ) : (
              <ChevronRight size={20} />
            )}
          </span>
          <span className="mobile-icon">
            {sidebarOpen ? <ChevronUp size={19} /> : <ChevronDown size={19} />}
          </span>
          <span className="sidebar-toggle-label">
            {sidebarOpen ? "Hide trip panel" : "Show trip panel"}
          </span>
        </button>
        <aside id="trip-sidebar" hidden={!sidebarOpen}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              search();
            }}
          >
            <div className="row title">
              <h1>Plan your trip</h1>
              <span className="spacer" />
              <button
                type="button"
                className="link"
                disabled={busy}
                onClick={() => search(true)}
              >
                Load sample
              </button>
            </div>
            <div className="locations">
              {["from", "to"].map((k, i) => (
                <label key={k}>
                  <span className={"letter l" + i}>{i ? "B" : "A"}</span>
                  <input
                    aria-label={i ? "Destination" : "Origin"}
                    placeholder={i ? "Destination" : "Origin"}
                    {...field(k)}
                  />
                </label>
              ))}
              <button
                type="button"
                title="Swap locations"
                onClick={() => set({ ...form, from: form.to, to: form.from })}
              >
                <ArrowDownUp size={17} />
              </button>
            </div>
            <div className="fields">
              <label>
                Departure · local time
                <input type="datetime-local" {...field("date")} />
              </label>
              <label>
                Load weight
                <div className="weight">
                  <input
                    type="number"
                    min="0"
                    max="999999"
                    {...field("load")}
                  />
                  <span>lb</span>
                </div>
              </label>
            </div>
            <div className="row interval">
              Checkpoint spacing
              <span className="spacer" />
              <div>
                {[10, 25, 50].map((n) => (
                  <button
                    type="button"
                    key={n}
                    aria-pressed={form.step === n}
                    onClick={() => set({ ...form, step: n })}
                  >
                    {n} mi
                  </button>
                ))}
              </div>
            </div>
            <button className="primary" disabled={busy}>
              <Navigation size={17} />
              {busy ? "Calculating…" : "Compare live routes"}
            </button>
            {busy && (
              <p className="progress" role="status">
                {trip
                  ? "Updating routes and weather…"
                  : "Loading routes and weather…"}
              </p>
            )}
            {error && (
              <p role="alert">
                {error} {trip && "Previous results retained."}
              </p>
            )}
          </form>
          {trip && (
            <article>
              <div className="row title">
                <h2>Route options</h2>
                <span className="spacer" />
                <span className="status">
                  {trip.demoMode ? "Sample weather" : "Live forecast"}
                </span>
              </div>
              {stale && (
                <p>Showing previous results. Recalculate to apply changes.</p>
              )}
              {trip.options.length < 3 && (
                <p>Only {trip.options.length} distinct route(s) available.</p>
              )}
              {trip.options[0].peak === 4 && (
                <p>No Travel on every route. Change departure.</p>
              )}
              {trip.options.map((r, i) => (
                <div
                  key={r.id}
                  className={"card " + (selected === r.id ? "selected" : "")}
                  style={{ "--line": lines[r.id] }}
                >
                  <button
                    className="summary"
                    onClick={() => view(r.id)}
                    aria-pressed={selected === r.id}
                  >
                    <div className="row">
                      <b className="number">{r.id + 1}</b>
                      <strong>{duration(r.seconds)}</strong>
                      <span className="miles">{Math.round(r.distance)} mi</span>
                      <span className="spacer" />
                      {!i && r.peak < 4 && (
                        <span className="best">
                          <ShieldCheck size={14} />
                          Recommended
                        </span>
                      )}
                    </div>
                    <div className="row sub">
                      <span>ETA {dateTime(r.stops.at(-1).eta)}</span>
                      <span className="spacer" />
                      <i style={{ background: colors[r.peak] }} />
                      {levels[r.peak]} peak
                    </div>
                    <div
                      className="riskbar"
                      role="img"
                      aria-label={levels
                        .map(
                          (level, risk) =>
                            `${level}: ${r.miles[risk].toFixed(1)} miles`,
                        )
                        .join(", ")}
                    >
                      {r.miles.map((miles, risk) => (
                        <span
                          key={risk}
                          style={{
                            width: `${(miles / r.distance) * 100}%`,
                            background: colors[risk],
                          }}
                        />
                      ))}
                    </div>
                    <div className="riskmiles">{riskSummary(r)}</div>
                  </button>
                  {selected === r.id && (
                    <button className="details" onClick={() => open("detail")}>
                      {r.stops.length} checkpoints · Risk breakdown
                      <ChevronRight size={15} />
                    </button>
                  )}
                </div>
              ))}
              
            </article>
          )}
        </aside>
        <MapView {...{ trip, selected, choose: view, focus }} />
      </section>
      {modal && (
        <dialog
          open
          onKeyDown={(e) => {
            if (e.key === "Escape") open("");
          }}
        >
          <div className="sheet">
            <div className="row title">
              <h2>
                {modal === "info"
                  ? "Risk guide"
                  : "Route " + (selected + 1) + " · Checkpoints"}
              </h2>
              <span className="spacer" />
              <button autoFocus aria-label="Close" onClick={() => open("")}>
                <X />
              </button>
            </div>
            {modal === "info" ? (
              <>
                
                <table>
                  <thead>
                    <tr>
                      <th>Risk</th>
                      <th>Wind mph</th>
                      <th>Rain in/h</th>
                      <th>Snow in/h</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ["<25", "<0.10", "<0.5"],
                      ["25–<35", "0.10–<0.25", "0.5–<1"],
                      ["35–<45", "0.25–<0.50", "1–<2"],
                      ["45–<55", "0.50–1", "2–3"],
                      ["≥55", ">1", ">3"],
                    ].map((a, i) => (
                      <tr key={i}>
                        <td>
                          <i style={{ background: colors[i] }} />
                          {levels[i]}
                        </td>
                        {a.map((s, j) => (
                          <td key={j}>{s}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
               
              </>
            ) : (
              <>
                <p>
                  {trip.demoMode ? "Sample · " : ""}
                  {trip.form.from} → {trip.form.to} ·{" "}
                  {trip.load.toLocaleString()} lb · Average{" "}
                  {active.average.toFixed(2)}/4
                </p>
                <div className="breakdown">
                  {levels.map((l, i) => (
                    <span key={l}>
                      <i style={{ background: colors[i] }} />
                      {l}
                      <b>{active.miles[i].toFixed(1)} mi</b>
                    </span>
                  ))}
                </div>
                <p>
                  Choose a checkpoint to locate it on the map. Rain and snow are
                  in inches per hour.
                </p>
                <div className="stop">
                  <b>Mile</b>
                  <b>Local ETA</b>
                  <b>Wind</b>
                  <b>Rain</b>
                  <b>Snow</b>
                  <b>Risk</b>
                </div>
                {active.stops.map((p, i) => (
                  <button
                    key={i}
                    className="stop"
                    onClick={() => {
                      point(null);
                      open("");
                      document.querySelector("main").scrollIntoView();
                      setTimeout(() => point(selected + "-" + i), 30);
                    }}
                  >
                    <span>{p.m.toFixed(1)}</span>
                    <span>{dateTime(p.eta)}</span>
                    <span>{p.wind.toFixed(1)} mph</span>
                    <span>{p.rain.toFixed(3)}</span>
                    <span>{p.snow.toFixed(2)}</span>
                    <span>
                      <i style={{ background: colors[p.risk] }} />
                      {levels[p.risk]}
                    </span>
                  </button>
                ))}
              </>
            )}
          </div>
        </dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
