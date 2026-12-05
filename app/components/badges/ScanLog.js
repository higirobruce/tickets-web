"use client";
import { msg } from "../../lib/i18n/core";
import { useT } from "../../lib/i18n/client";
import useListControls from "../../hooks/useListControls";
import useServerList from "../../hooks/useServerList";
import Pager, { placeOf } from "../Pager";

const RESULT = {
  valid: { label: msg("Valid"), chip: "chip-ok" },
  revoked: { label: msg("Revoked"), chip: "chip-bad" },
  "wrong-event": { label: msg("Wrong event"), chip: "chip-warn" },
};

/** Every scan of a staff badge at a gate, newest first. Ticket scans are not here. */
export default function ScanLog({ event }) {
  const t = useT();
  const list = useListControls();
  const { data, error } = useServerList(`/events/${event}/badges/scans`, { page: list.page, size: list.size }, { onPage: list.setPage });
  if (error) return <div role="alert" className="notice-bad">{error}</div>;
  if (!data) return <p className="text-sm text-ink-soft">{t("Loading...")}</p>;
  if (!data.total) return <p className="text-sm text-ink-soft">{t("No staff badge has been scanned yet.")}</p>;
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>{t("When")}</th><th>{t("Name")}</th><th>{t("Staff ID")}</th><th>{t("Role")}</th><th>{t("Result")}</th><th>{t("Scanned by")}</th></tr></thead>
          <tbody>
            {data.scans.map((s) => (
              <tr key={s._id}>
                <td className="nowrap text-ink-soft">{t.date(s.at, "D MMM, HH:mm:ss")}</td>
                <td className="font-medium">{s.name || "—"}</td>
                <td className="nowrap tabular-nums">{s.staffId || "—"}</td>
                <td className="nowrap">{s.roleLabel ? t(s.roleLabel) : "—"}</td>
                <td><span className={(RESULT[s.result] || RESULT.valid).chip}>{t((RESULT[s.result] || { label: s.result }).label)}</span></td>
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
