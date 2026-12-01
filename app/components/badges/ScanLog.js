"use client";
import { eventTime } from "../../lib/format";
import useListControls from "../../hooks/useListControls";
import useServerList from "../../hooks/useServerList";
import Pager, { placeOf } from "../Pager";

const RESULT = {
  valid: { label: "Valid", chip: "chip-ok" },
  revoked: { label: "Revoked", chip: "chip-bad" },
  "wrong-event": { label: "Wrong event", chip: "chip-warn" },
};

/** Every scan of a staff badge at a gate, newest first. Ticket scans are not here. */
export default function ScanLog({ event }) {
  const list = useListControls();
  const { data, error } = useServerList(`/events/${event}/badges/scans`, { page: list.page, size: list.size }, { onPage: list.setPage });
  if (error) return <div role="alert" className="notice-bad">{error}</div>;
  if (!data) return <p className="text-sm text-ink-soft">Loading...</p>;
  if (!data.total) return <p className="text-sm text-ink-soft">No staff badge has been scanned yet.</p>;
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>When</th><th>Name</th><th>Staff ID</th><th>Role</th><th>Result</th><th>Scanned by</th></tr></thead>
          <tbody>
            {data.scans.map((s) => (
              <tr key={s._id}>
                <td className="nowrap text-ink-soft">{eventTime(s.at).format("D MMM, HH:mm:ss")}</td>
                <td className="font-medium">{s.name || "—"}</td>
                <td className="nowrap tabular-nums">{s.staffId || "—"}</td>
                <td className="nowrap">{s.roleLabel || "—"}</td>
                <td><span className={(RESULT[s.result] || RESULT.valid).chip}>{(RESULT[s.result] || { label: s.result }).label}</span></td>
                <td className="nowrap">{s.by || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager {...placeOf(data, data.scans.length)} onPage={list.setPage} />
    </div>
  );
}
