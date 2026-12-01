"use client";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";

/** The access zones each role opens at this event, one line each, separated by commas. */
export default function ZonesPanel({ event, setup, onSaved }) {
  const [text, setText] = useState({});
  const [state, setState] = useState({ busy: false, error: null, saved: false });

  useEffect(() => {
    setText(Object.fromEntries(setup.roles.map((r) => [r.key, r.zones.join(", ")])));
  }, [setup]);

  async function save(e) {
    e.preventDefault();
    setState({ busy: true, error: null, saved: false });
    try {
      const zones = Object.fromEntries(Object.entries(text).map(([k, v]) => [k, v.split(",").map((z) => z.trim()).filter(Boolean)]));
      const res = await api.put(`/events/${event}/badge-zones`, { zones });
      setState({ busy: false, error: null, saved: true });
      onSaved(res);
    } catch (err) {
      setState({ busy: false, error: `${err.message || err}`, saved: false });
    }
  }

  return (
    <form onSubmit={save} aria-label="Roles and zones" className="card p-5 space-y-4">
      <div className="space-y-1">
        <h2 className="font-display font-medium">Roles and zones</h2>
        <p className="text-sm text-ink-soft">Each role has its own colour. Say which zones its badge opens, separated by commas; this is printed on the badge and shown at the gate. A badge printed earlier keeps the zones it had until it is printed again.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {setup.roles.map((r) => (
          <div key={r.key}>
            <label htmlFor={`zones-${r.key}`} className="label flex items-center gap-2">
              <span className="inline-block size-3 rounded-full ring-1 ring-black/10" style={{ background: r.color }} aria-hidden="true" />
              {r.label}
            </label>
            <input id={`zones-${r.key}`} className="input" value={text[r.key] ?? ""} onChange={(e) => setText({ ...text, [r.key]: e.target.value })} placeholder={setup.defaults[r.key].join(", ")} />
          </div>
        ))}
      </div>
      {state.error && <div role="alert" className="notice-bad">{state.error}</div>}
      {state.saved && <div role="status" className="notice-ok">Zones saved.</div>}
      <button type="submit" className="btn-primary" disabled={state.busy}>{state.busy ? "Saving..." : "Save zones"}</button>
    </form>
  );
}
