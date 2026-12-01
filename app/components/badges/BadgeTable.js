"use client";
import { useState } from "react";
import AuthImage from "../AuthImage";
import { RoleChip } from "../BadgeCard";
import { eventTime } from "../../lib/format";
import { EditModal, MoreMenu, PreviewModal } from "./BadgeActions";

const initials = (name) => name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

/** One page of badges, with what can be done to each. */
export default function BadgeTable({ event, info, badges, loading, onChanged, onError }) {
  const [preview, setPreview] = useState(null);
  const [editing, setEditing] = useState(null);
  return (
    <>
      <div className={`overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
        <table className="data-table">
          <thead>
            <tr><th aria-label="Photo" /><th>Name</th><th>Role</th><th>Staff ID</th><th>Status</th><th>Scanned</th><th aria-label="Actions" /></tr>
          </thead>
          <tbody>
            {badges.map((b) => (
              <tr key={b._id} className={b.status === "revoked" ? "opacity-70" : ""}>
                <td className="!py-1.5">
                  <span className="grid size-10 place-items-center overflow-hidden rounded-full bg-mist text-xs font-semibold text-ink-soft">
                    <AuthImage path={b.hasPhoto ? `/badges/${b._id}/photo?v=${b.reissuedAt || b.createdAt}-${b.hasPhoto}` : null} alt="" className="size-full object-cover" fallback={<span aria-hidden="true">{initials(b.fullName)}</span>} />
                  </span>
                </td>
                <td className="min-w-40">
                  <div className="font-medium">{b.fullName}</div>
                  <div className="text-xs text-ink-soft">{b.organisation}</div>
                </td>
                <td><RoleChip badge={b} /></td>
                <td className="nowrap tabular-nums">{b.staffId}</td>
                <td>
                  {b.status === "revoked"
                    ? <span className="chip-bad" title={b.revokeReason || undefined}>Revoked</span>
                    : <span className="chip-ok">Active</span>}
                </td>
                <td className="nowrap text-ink-soft tabular-nums">{b.scans ? `${b.scans}× · ${eventTime(b.lastScan).format("D MMM, HH:mm")}` : "—"}</td>
                <td className="nowrap">
                  <div className="flex items-center justify-end gap-2">
                    <button type="button" className="btn-secondary btn-sm" aria-label={`Preview badge of ${b.fullName}`} onClick={() => setPreview(b)}>Preview</button>
                    <button type="button" className="btn-ghost btn-sm" aria-label={`Edit ${b.fullName}`} onClick={() => setEditing(b)}>Edit</button>
                    <MoreMenu event={event} badge={b} onChanged={onChanged} onError={onError} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {preview && <PreviewModal event={event} badge={preview} info={info} onClose={() => setPreview(null)} />}
      {editing && <EditModal event={event} badge={editing} setup={info} onClose={() => setEditing(null)} onSaved={(m) => { setEditing(null); onChanged(m); }} />}
    </>
  );
}
