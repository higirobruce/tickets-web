"use client";
import { useState } from "react";
import RowList from "../RowList";
import { RoleChip } from "../BadgeCard";
import { orgName } from "../../lib/badges";
import { useT } from "../../lib/i18n/client";
import BadgeFace from "./BadgeFace";
import BadgePanel from "./BadgePanel";

const columns = (t) => [
  { head: t("Role"), cell: (b) => <RoleChip badge={b} /> },
  { head: t("Staff ID"), cell: (b) => <span className="whitespace-nowrap tabular-nums">{b.staffId}</span> },
  { head: t("Status"), cell: (b) => (b.status === "revoked" ? <span className="chip-bad" title={b.revokeReason || undefined}>{t("Revoked")}</span> : <span className="chip-ok">{t("Active")}</span>) },
  { head: t("Scanned"), cell: (b) => <span className="tabular-nums text-ink-soft">{b.scans ? `${b.scans}× · ${t.date(b.lastScan, "D MMM, HH:mm")}` : "—"}</span> },
];

/** One page of badges, each opening on a click. */
export default function BadgeTable({ event, info, badges, loading, onChanged }) {
  const t = useT();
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
          openLabel={(b) => t("Manage {name}", { name: b.fullName })}
          onOpen={setOpened}
          dim={(b) => b.status === "revoked"}
          grid="lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1.15fr)_5.5rem_minmax(0,1fr)_1.5rem]"
          stack="grid-cols-2 sm:grid-cols-4"
          lead={{ head: t("Name"), media: (b) => <BadgeFace badge={b} look={look} />, title: (b) => b.fullName, under: (b) => <div className="truncate text-xs text-muted">{orgName(b.organisation, t)}</div> }}
          columns={columns(t)}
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
