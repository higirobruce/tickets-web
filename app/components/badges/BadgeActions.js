"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import { badgeDay, download } from "../../lib/badges";
import BadgeCard from "../BadgeCard";
import Modal from "../Modal";

/** The badge as it prints, with its QR, and a PDF of just this one. */
export function PreviewModal({ event, badge, info, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get(`/events/${event}/badges/${badge._id}/preview`).then(setData).catch((err) => setError(`${err.message || err}`));
  }, [event, badge._id]);

  async function pdf() {
    setBusy(true);
    try {
      download(`${badge.staffId}.pdf`, await api.blob(`/events/${event}/badges/pdf`, { method: "POST", body: { ids: [badge._id], layout: "single", includeRevoked: true } }));
    } catch (err) {
      setError(`${err.message || err}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Badge preview" subtitle={`${badge.fullName} · ${badge.staffId}`} onClose={onClose}>
      {error && <div role="alert" className="notice-bad">{error}</div>}
      {data && (
        <>
          <BadgeCard badge={data} event={info.event} qr={data.qr} day={badgeDay(info.event.date)} photoPath={data.hasPhoto ? `/badges/${badge._id}/photo?v=${data.reissuedAt || data.createdAt}` : null} />
          {data.status === "revoked" && <div className="notice-bad" role="status">This badge is revoked: its QR fails at the gate.</div>}
          <p className="text-xs text-ink-soft">This is how the badge looks. The PDF is what to print, at ID-card size (85.6 × 54 mm).</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={pdf}>{busy ? "Making the PDF..." : "Download this badge (PDF)"}</button>
            <button type="button" className="btn-ghost btn-sm" onClick={onClose}>Close</button>
          </div>
        </>
      )}
      {!data && !error && <p className="text-sm text-ink-soft">Loading...</p>}
    </Modal>
  );
}

/** Change a person's details. A new role means a new badge, which the form says before it is saved. */
export function EditModal({ event, badge, setup, onClose, onSaved }) {
  const [form, setForm] = useState({ fullName: badge.fullName, organisation: badge.organisation === "In-house" ? "" : badge.organisation, role: badge.role, zones: badge.ownZones ? badge.zones.join(", ") : "" });
  const [state, setState] = useState({ busy: false, error: null });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const roleChanged = form.role !== badge.role;
  const standard = setup.roles.find((r) => r.key === form.role)?.zones || [];

  async function save(e) {
    e.preventDefault();
    if (!form.fullName.trim()) return setState({ busy: false, error: "Enter the person's full name." });
    setState({ busy: true, error: null });
    try {
      const zones = form.zones.split(",").map((z) => z.trim()).filter(Boolean);
      const res = await api.put(`/events/${event}/badges/${badge._id}`, { fullName: form.fullName, organisation: form.organisation, role: form.role, zones: zones.length ? zones : null });
      onSaved(res.replaced ? `${res.fullName} now has the ID ${res.staffId}. Print the new badge: the old QR no longer works.` : `Saved ${res.fullName}.`);
    } catch (err) {
      setState({ busy: false, error: `${err.message || err}` });
    }
  }

  return (
    <Modal title="Edit badge" subtitle={badge.staffId} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <div><label htmlFor="e-name" className="label">Full name</label><input id="e-name" className="input" value={form.fullName} onChange={set("fullName")} maxLength={80} /></div>
        <div><label htmlFor="e-org" className="label">Organisation</label><input id="e-org" className="input" placeholder="In-house" value={form.organisation} onChange={set("organisation")} maxLength={60} /></div>
        <div>
          <label htmlFor="e-role" className="label">Role</label>
          <select id="e-role" className="input" value={form.role} onChange={set("role")}>{setup.roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select>
          {roleChanged && <p role="status" className="notice-warn mt-2">A new role makes a new badge with a new ID and QR. Print it again; the old badge stops working.</p>}
        </div>
        <div>
          <label htmlFor="e-zones" className="label">Zones for this person only (optional)</label>
          <input id="e-zones" className="input" value={form.zones} onChange={set("zones")} placeholder={standard.join(", ")} />
          <p className="mt-1 text-xs text-ink-soft">Leave empty to use the role&apos;s zones: {standard.join(", ") || "none"}.</p>
        </div>
        {state.error && <div role="alert" className="notice-bad">{state.error}</div>}
        <div className="flex gap-2">
          <button type="submit" className="btn-primary btn-sm" disabled={state.busy}>{state.busy ? "Saving..." : "Save"}</button>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

/** The less common things to do with a badge, in a small dialog (a menu would be cut off by the table). */
export function MoreMenu({ event, badge, onChanged, onError }) {
  const file = useRef(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const base = `/events/${event}/badges/${badge._id}`;

  async function run(request, message) {
    setBusy(true);
    try {
      await request();
      setOpen(false);
      onChanged(message);
    } catch (err) {
      setOpen(false);
      onError(`${err.message || err}`);
    } finally {
      setBusy(false);
    }
  }
  const upload = (e) => {
    const picture = e.target.files?.[0];
    e.target.value = "";
    if (!picture) return;
    const body = new FormData();
    body.append("photo", picture);
    run(() => api.post(`${base}/photo`, body), `Saved the photo of ${badge.fullName}.`);
  };
  const revoke = () => {
    const reason = window.prompt(`Revoke the badge of ${badge.fullName}? Its QR will fail at the gate.\n\nWhy? (optional)`, "");
    if (reason !== null) run(() => api.post(`${base}/revoke`, { reason }), `Revoked the badge of ${badge.fullName}.`);
  };
  const reissue = () =>
    window.confirm(`Make a new QR for ${badge.fullName}? The old badge stops working, and the new one must be printed.`) &&
    run(() => api.post(`${base}/reissue`), `New QR for ${badge.fullName}. Print the badge again.`);
  const remove = () =>
    window.confirm(`Delete the badge of ${badge.fullName}? This cannot be undone.`) && run(() => api.delete(base), `Deleted the badge of ${badge.fullName}.`);

  const item = "flex w-full flex-col items-start rounded-[var(--radius-control)] px-3 py-2.5 text-left text-sm ring-1 ring-mist hover:bg-brand-soft disabled:opacity-50";
  return (
    <>
      <button type="button" className="btn-ghost btn-sm" aria-label={`More for ${badge.fullName}`} onClick={() => setOpen(true)}>More</button>
      {open && (
        <Modal title={badge.fullName} subtitle={badge.staffId} onClose={() => setOpen(false)}>
          <div className="space-y-2">
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label={`Photo of ${badge.fullName}`} onChange={upload} />
            <button type="button" className={item} disabled={busy} onClick={() => file.current?.click()}>
              <span className="font-medium">{badge.hasPhoto ? "Change photo" : "Add photo"}</span>
              <span className="text-xs text-ink-soft">A clear picture of the face. It is cropped square and kept privately.</span>
            </button>
            {badge.hasPhoto && (
              <button type="button" className={item} disabled={busy} onClick={() => run(() => api.delete(`${base}/photo`), `Removed the photo of ${badge.fullName}.`)}>
                <span className="font-medium">Remove photo</span>
              </button>
            )}
            <button type="button" className={item} disabled={busy} onClick={reissue}>
              <span className="font-medium">New QR (lost badge)</span>
              <span className="text-xs text-ink-soft">Same person and ID, a new QR. The old one stops working.</span>
            </button>
            {badge.status === "revoked" ? (
              <button type="button" className={item} disabled={busy} onClick={() => run(() => api.post(`${base}/restore`), `Restored the badge of ${badge.fullName}.`)}>
                <span className="font-medium">Restore badge</span>
                <span className="text-xs text-ink-soft">Takes the revocation back.</span>
              </button>
            ) : (
              <button type="button" className={`${item} text-bad`} disabled={busy} onClick={revoke}>
                <span className="font-medium">Revoke badge</span>
                <span className="text-xs">Its QR fails at the gate from now on.</span>
              </button>
            )}
            {!badge.scans && (
              <button type="button" className={`${item} text-bad`} disabled={busy} onClick={remove}>
                <span className="font-medium">Delete</span>
                <span className="text-xs">For a badge made by mistake. One that was scanned is kept.</span>
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
