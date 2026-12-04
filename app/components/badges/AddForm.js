"use client";
import { useRef, useState } from "react";
import { api } from "../../lib/api";
import Modal from "../Modal";
import { useConfirm } from "../Confirm";

/**
 * Adds one person: name, role, organisation, and a picture if there is one at hand. The window stays open
 * for the next one, keeping the role and organisation.
 */
export default function AddForm({ event, roles, onAdded, onClose }) {
  const [form, setForm] = useState({ fullName: "", role: "", organisation: "" });
  const [state, setState] = useState({ busy: false, error: null, added: null });
  const file = useRef(null);
  const [ask, asking] = useConfirm();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const role = roles.find((r) => r.key === form.role);

  async function submit(e) {
    e.preventDefault();
    if (!form.fullName.trim()) return setState({ busy: false, error: "Enter the person's full name.", added: null });
    if (!form.role) return setState({ busy: false, error: "Choose a role.", added: null });
    setState({ busy: true, error: null, added: null });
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
      const added = note || `Added ${badge.fullName}: ${badge.staffId}.`;
      setState({ busy: false, error: null, added });
      onAdded(added);
    } catch (err) {
      setState({ busy: false, error: `${err.message || err}`, added: null });
    }
  }

  async function leave() {
    const typed = form.fullName.trim() || file.current?.files?.length;
    if (typed && (await ask({ title: "Discard this person?", text: "They have not been added.", action: "Discard", back: "Keep editing", danger: true })) === null) return;
    onClose();
  }

  return (
    <>
    <Modal
      title="Add a person"
      onClose={leave}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={leave}>{state.added ? "Done" : "Cancel"}</button>
          <button type="submit" form="add-person" className="btn-primary" disabled={state.busy}>{state.busy ? "Adding..." : "Add person"}</button>
        </>
      }
    >
      {state.added && <div role="status" className="notice-ok">{state.added}</div>}
      <form id="add-person" onSubmit={submit} noValidate aria-label="Add a person" className="space-y-3">
        <div>
          <label htmlFor="b-name" className="label">Full name</label>
          <input id="b-name" className="input" value={form.fullName} onChange={set("fullName")} maxLength={80} autoComplete="off" />
        </div>
        <div>
          <label htmlFor="b-role" className="label">Role</label>
          <select id="b-role" className="input" value={form.role} onChange={set("role")}>
            <option value="">Choose a role</option>
            {roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
          {role && <p className="mt-1 text-xs text-muted">Access: {role.zones.join(", ") || "none"}</p>}
        </div>
        <div>
          <label htmlFor="b-org" className="label">Organisation</label>
          <input id="b-org" className="input" placeholder="In-house" value={form.organisation} onChange={set("organisation")} maxLength={60} autoComplete="off" />
        </div>
        <div>
          <label htmlFor="b-photo" className="label">Photo (optional)</label>
          <input id="b-photo" ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-brand-soft file:px-4 file:py-2 file:text-sm file:font-medium file:text-brand" />
          <p className="mt-1 text-xs text-muted">A clear picture of the face; it is cropped square.</p>
        </div>
        {state.error && <div role="alert" className="notice-bad">{state.error}</div>}
      </form>
    </Modal>
    {asking}
    </>
  );
}
