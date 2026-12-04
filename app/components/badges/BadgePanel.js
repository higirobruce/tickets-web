"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import { badgeDay, download } from "../../lib/badges";
import { eventTime } from "../../lib/format";
import BadgeCard from "../BadgeCard";
import Modal from "../Modal";
import { useConfirm } from "../Confirm";
import BadgeFace from "./BadgeFace";

const zonesTyped = (badge) => (badge.ownZones ? badge.zones.join(", ") : "");
const detailsOf = (badge) => ({ fullName: badge.fullName, organisation: badge.organisation === "In-house" ? "" : badge.organisation, role: badge.role, zones: zonesTyped(badge) });

function Section({ title, hint, children }) {
  return (
    <section aria-label={title} className="space-y-3 border-t border-hair pt-5">
      <div>
        <h3 className="font-semibold text-[15px]">{title}</h3>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** One thing that can be done to a badge: what it is, what it means, and its button. */
function Action({ text, label, danger, disabled, onClick }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="min-w-0 flex-1 basis-40 text-xs text-muted">{text}</p>
      <button type="button" className={`btn-ghost btn-sm ${danger ? "!text-bad !ring-bad/40 hover:!bg-bad-soft" : ""}`} disabled={disabled} onClick={onClick}>{label}</button>
    </div>
  );
}

/**
 * Everything about one badge, beside the list: how it prints, the person's details, their photo, and what
 * can be done with it. A change of photo leaves the panel open (`onPhoto`); anything else ends it (`onDone`).
 */
export default function BadgePanel({ event, badge, info, look, onClose, onPhoto, onDone }) {
  const base = `/events/${event}/badges/${badge._id}`;
  const file = useRef(null);
  const [preview, setPreview] = useState(null);
  const start = detailsOf(badge);
  const [form, setForm] = useState(start);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null); // what is being done
  const [ask, asking] = useConfirm();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const changed = Object.keys(start).some((k) => form[k] !== start[k]);
  const standard = info.roles.find((r) => r.key === form.role)?.zones || [];

  useEffect(() => {
    api.get(`${base}/preview`).then(setPreview).catch((err) => setError(`${err.message || err}`));
  }, [base, look]);

  async function run(what, request, then) {
    setBusy(what);
    setError(null);
    try {
      const result = await request();
      await then(result);
    } catch (err) {
      setError(`${err.message || err}`);
    } finally {
      setBusy(null);
    }
  }

  const pdf = () =>
    run("pdf", () => api.blob(`/events/${event}/badges/pdf`, { method: "POST", body: { ids: [badge._id], layout: "single", includeRevoked: true } }), (blob) => download(`${badge.staffId}.pdf`, blob));

  async function save(e) {
    e.preventDefault();
    if (!form.fullName.trim()) return setError("Enter the person's full name.");
    if (form.role !== badge.role && (await ask({ title: `Make a new badge for ${badge.fullName}?`, text: "A new role gives a new ID and QR. The old badge stops working, and the new one must be printed.", action: "Make new badge", back: "Keep editing" })) === null) return;
    const zones = form.zones.split(",").map((z) => z.trim()).filter(Boolean);
    run("save", () => api.put(base, { fullName: form.fullName, organisation: form.organisation, role: form.role, zones: zones.length ? zones : null }),
      (res) => onDone(res.replaced ? `${res.fullName} now has the ID ${res.staffId}. Print the new badge: the old QR no longer works.` : `Saved ${res.fullName}.`));
  }

  const photoSaved = (message) => () => onPhoto(message);
  function upload(e) {
    const picture = e.target.files?.[0];
    e.target.value = "";
    if (!picture) return;
    const body = new FormData();
    body.append("photo", picture);
    run("photo", () => api.post(`${base}/photo`, body), photoSaved(`Saved the photo of ${badge.fullName}.`));
  }

  const done = (message) => () => onDone(message);
  async function revoke() {
    const reason = await ask({ title: `Revoke the badge of ${badge.fullName}?`, text: "Its QR will fail at the gate.", field: { label: "Why? (optional)", placeholder: "Lost badge" }, action: "Revoke badge", back: "Keep badge", danger: true });
    if (reason !== null) run("revoke", () => api.post(`${base}/revoke`, { reason }), done(`Revoked the badge of ${badge.fullName}.`));
  }
  async function reissue() {
    if ((await ask({ title: `Make a new QR for ${badge.fullName}?`, text: "The old badge stops working, and the new one must be printed.", action: "Make new QR" })) === null) return;
    run("reissue", () => api.post(`${base}/reissue`), done(`New QR for ${badge.fullName}. Print the badge again.`));
  }
  async function restore() {
    if ((await ask({ title: `Restore the badge of ${badge.fullName}?`, text: "Its QR works at the gate again.", action: "Restore badge", back: "Keep it revoked" })) === null) return;
    run("restore", () => api.post(`${base}/restore`), done(`Restored the badge of ${badge.fullName}.`));
  }
  async function removePhoto() {
    if ((await ask({ title: `Remove the photo of ${badge.fullName}?`, text: "The badge prints without it. To bring it back, you need the picture file again.", action: "Remove photo", back: "Keep photo", danger: true })) === null) return;
    run("photo", () => api.delete(`${base}/photo`), photoSaved(`Removed the photo of ${badge.fullName}.`));
  }
  async function remove() {
    if ((await ask({ title: `Delete the badge of ${badge.fullName}?`, text: "This cannot be undone.", action: "Delete badge", back: "Keep badge", danger: true })) === null) return;
    run("delete", () => api.delete(base), done(`Deleted the badge of ${badge.fullName}.`));
  }
  async function leave() {
    if (changed && (await ask({ title: "Discard your changes?", text: `The changes to ${badge.fullName} have not been saved.`, action: "Discard", back: "Keep editing", danger: true })) === null) return;
    onClose();
  }

  // These end the panel, which would lose what has been typed above.
  const held = Boolean(busy) || changed;

  return (
    <>
      <Modal
        side
        title={badge.fullName}
        subtitle={`${badge.staffId} · ${badge.roleLabel}`}
        media={<BadgeFace badge={badge} look={look} />}
        onClose={leave}
        footer={
          <>
            {error && <div role="alert" className="notice-bad w-full">{error}</div>}
            <button type="button" className="btn-ghost" onClick={leave}>Cancel</button>
            <button type="submit" form="badge-details" className="btn-primary" disabled={Boolean(busy) || !changed}>{busy === "save" ? "Saving..." : "Save changes"}</button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          {badge.status === "revoked" ? <span className="chip-bad">Revoked</span> : <span className="chip-ok">Active</span>}
          <span className="text-xs text-muted">{badge.scans ? `Scanned ${badge.scans}×, last ${eventTime(badge.lastScan).format("D MMM, HH:mm")}` : "Not scanned yet"}</span>
        </div>
        {badge.status === "revoked" && <div className="notice-bad" role="status">This badge is revoked: its QR fails at the gate.{badge.revokeReason ? ` Reason: ${badge.revokeReason}` : ""}</div>}

        <div className="space-y-3 rounded-[var(--radius-control)] bg-head p-4 text-center ring-1 ring-hair">
          {preview ? (
            <BadgeCard badge={preview} event={info.event} qr={preview.qr} day={badgeDay(info.event.date)} photoPath={preview.hasPhoto ? `/badges/${badge._id}/photo?v=${preview.reissuedAt || preview.createdAt}-${look}` : null} />
          ) : (
            <p className="py-10 text-sm text-ink-soft">Loading the badge...</p>
          )}
          <button type="button" className="btn-ghost btn-sm" disabled={Boolean(busy) || !preview} onClick={pdf}>{busy === "pdf" ? "Making the PDF..." : "Download this badge (PDF)"}</button>
        </div>

        <Section title="Details">
          <form id="badge-details" onSubmit={save} noValidate className="space-y-3">
            <div><label htmlFor="e-name" className="label">Full name</label><input id="e-name" className="input" value={form.fullName} onChange={set("fullName")} maxLength={80} /></div>
            <div><label htmlFor="e-org" className="label">Organisation</label><input id="e-org" className="input" placeholder="In-house" value={form.organisation} onChange={set("organisation")} maxLength={60} /></div>
            <div>
              <label htmlFor="e-role" className="label">Role</label>
              <select id="e-role" className="input" value={form.role} onChange={set("role")}>{info.roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select>
              {form.role !== badge.role && <p role="status" className="notice-warn mt-2">A new role makes a new badge with a new ID and QR. Print it again; the old badge stops working.</p>}
            </div>
            <div>
              <label htmlFor="e-zones" className="label">Zones for this person only (optional)</label>
              <input id="e-zones" className="input" value={form.zones} onChange={set("zones")} placeholder={standard.join(", ")} />
              <p className="mt-1 text-xs text-muted">Leave empty to use the role&apos;s zones: {standard.join(", ") || "none"}.</p>
            </div>
          </form>
        </Section>

        <Section title="Photo" hint="A clear picture of the face. It is cropped square and kept privately.">
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label={`Photo of ${badge.fullName}`} onChange={upload} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost btn-sm" disabled={Boolean(busy)} onClick={() => file.current?.click()}>{busy === "photo" ? "Saving..." : badge.hasPhoto ? "Change photo" : "Add photo"}</button>
            {badge.hasPhoto && <button type="button" className="btn-ghost btn-sm" disabled={Boolean(busy)} onClick={removePhoto}>Remove photo</button>}
          </div>
        </Section>

        <Section title="This badge" hint={changed ? "Save or discard your changes first." : undefined}>
          <Action text="Lost badge: same person and ID with a new QR. The old one stops working." label="New QR" disabled={held} onClick={reissue} />
          {badge.status === "revoked" ? (
            <Action text="Takes the revocation back." label="Restore badge" disabled={held} onClick={restore} />
          ) : (
            <Action text="Its QR fails at the gate from now on." label="Revoke badge" danger disabled={held} onClick={revoke} />
          )}
          {!badge.scans && <Action text="For a badge made by mistake. One that was scanned is kept." label="Delete" danger disabled={held} onClick={remove} />}
        </Section>
      </Modal>
      {asking}
    </>
  );
}
