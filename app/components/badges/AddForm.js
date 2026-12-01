"use client";
import { useRef, useState } from "react";
import { api } from "../../lib/api";

/** Adds one person: name, role, organisation, and a picture if there is one at hand. */
export default function AddForm({ event, roles, onAdded }) {
  const [form, setForm] = useState({ fullName: "", role: "", organisation: "" });
  const [state, setState] = useState({ busy: false, error: null });
  const file = useRef(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const role = roles.find((r) => r.key === form.role);

  async function submit(e) {
    e.preventDefault();
    if (!form.fullName.trim()) return setState({ busy: false, error: "Enter the person's full name." });
    if (!form.role) return setState({ busy: false, error: "Choose a role." });
    setState({ busy: true, error: null });
    try {
      const badge = await api.post(`/events/${event}/badges`, form);
      const picture = file.current?.files?.[0];
      let note = null;
      if (picture) {
        const body = new FormData();
        body.append("photo", picture);
        await api.post(`/events/${event}/badges/${badge._id}/photo`, body).catch((err) => { note = `Added, but the picture was not saved: ${err.message}`; });
      }
      setForm({ fullName: "", role: form.role, organisation: form.organisation });
      if (file.current) file.current.value = "";
      setState({ busy: false, error: null });
      onAdded(note || `Added ${badge.fullName}: ${badge.staffId}.`);
    } catch (err) {
      setState({ busy: false, error: `${err.message || err}` });
    }
  }

  return (
    <form onSubmit={submit} aria-label="Add a person" className="card p-5 grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor="b-name" className="label">Full name</label>
        <input id="b-name" className="input" value={form.fullName} onChange={set("fullName")} maxLength={80} autoComplete="off" />
      </div>
      <div>
        <label htmlFor="b-role" className="label">Role</label>
        <select id="b-role" className="input" value={form.role} onChange={set("role")}>
          <option value="">Choose a role</option>
          {roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
        </select>
        {role && <p className="mt-1 text-xs text-ink-soft">Access: {role.zones.join(", ") || "none"}</p>}
      </div>
      <div>
        <label htmlFor="b-org" className="label">Organisation</label>
        <input id="b-org" className="input" placeholder="In-house" value={form.organisation} onChange={set("organisation")} maxLength={60} autoComplete="off" />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="b-photo" className="label">Photo (optional)</label>
        <input id="b-photo" ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-brand-soft file:px-4 file:py-2 file:text-sm file:font-medium file:text-brand" />
        <p className="mt-1 text-xs text-ink-soft">A clear picture of the face; it is cropped square.</p>
      </div>
      {state.error && <div role="alert" className="notice-bad sm:col-span-2">{state.error}</div>}
      <div className="sm:col-span-2"><button type="submit" className="btn-primary" disabled={state.busy}>{state.busy ? "Adding..." : "Add person"}</button></div>
    </form>
  );
}
