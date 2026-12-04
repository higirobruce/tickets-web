"use client";
import { useState } from "react";
import RowList from "../RowList";
import { RoleChip } from "../BadgeCard";
import { eventTime } from "../../lib/format";
import BadgeFace from "./BadgeFace";
import BadgePanel from "./BadgePanel";

const COLUMNS = [
  { head: "Role", cell: (b) => <RoleChip badge={b} /> },
  { head: "Staff ID", cell: (b) => <span className="whitespace-nowrap tabular-nums">{b.staffId}</span> },
  { head: "Status", cell: (b) => (b.status === "revoked" ? <span className="chip-bad" title={b.revokeReason || undefined}>Revoked</span> : <span className="chip-ok">Active</span>) },
  { head: "Scanned", cell: (b) => <span className="tabular-nums text-ink-soft">{b.scans ? `${b.scans}× · ${eventTime(b.lastScan).format("D MMM, HH:mm")}` : "—"}</span> },
];

/** One page of badges, each opening on a click. */
export default function BadgeTable({ event, info, badges, loading, onChanged }) {
  const [opened, setOpened] = useState(null);
  const [look, setLook] = useState(0); // bumped when a photo changes, to fetch it again
  // The row as the list now has it; the one that was opened if a filter has since dropped it.
  const current = opened && (badges.find((b) => b._id === opened._id) || opened);
  return (
    <>
      <div className={`transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
        <RowList
          flush
          rows={badges}
          nameOf={(b) => b.fullName}
          openLabel={(b) => `Manage ${b.fullName}`}
          onOpen={setOpened}
          dim={(b) => b.status === "revoked"}
          grid="lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1.15fr)_5.5rem_minmax(0,1fr)_1.5rem]"
          stack="grid-cols-2 sm:grid-cols-4"
          lead={{ head: "Name", media: (b) => <BadgeFace badge={b} look={look} />, title: (b) => b.fullName, under: (b) => <div className="truncate text-xs text-muted">{b.organisation}</div> }}
          columns={COLUMNS}
        />
      </div>
      {current && (
        <BadgePanel
          key={current._id}
          event={event}
          badge={current}
          info={info}
          look={look}
          onClose={() => setOpened(null)}
          onPhoto={(message) => { setLook((n) => n + 1); onChanged(message); }}
          onDone={(message) => { setOpened(null); onChanged(message); }}
        />
      )}
    </>
  );
}
