"use client";
import { useState } from "react";
import { api } from "../../lib/api";
import { download, errorCsv, orgName, readCsvFile, templateCsv } from "../../lib/badges";
import Modal from "../Modal";
import FileField from "../FileField";
import { useT } from "../../lib/i18n/client";

/**
 * Many people from a CSV. The file is checked first and every row is shown with what will happen to it;
 * nothing is made until the organiser says so, and the rows with a problem come back as a file to fix.
 */
export default function ImportPanel({ event, onImported, onClose }) {
  const t = useT();
  const [csv, setCsv] = useState(null);
  const [name, setName] = useState("");
  const [plan, setPlan] = useState(null);
  const [state, setState] = useState({ busy: false, error: null });

  async function choose(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setState({ busy: true, error: null });
    setPlan(null);
    try {
      const text = await readCsvFile(file);
      setCsv(text);
      setName(file.name);
      setPlan(await api.post(`/events/${event}/badges/import`, { csv: text, dryRun: true }));
      setState({ busy: false, error: null });
    } catch (err) {
      setCsv(null);
      setState({ busy: false, error: `${err.message || err}` });
    }
  }

  async function run() {
    setState({ busy: true, error: null });
    try {
      const res = await api.post(`/events/${event}/badges/import`, { csv });
      setPlan(null);
      setCsv(null);
      setState({ busy: false, error: null });
      const added = t.n(res.created, "Added {count} person.", "Added {count} people.");
      onImported(res.skipped ? `${added} ${t.n(res.skipped, "Skipped {count} with a problem.", "Skipped {count} with a problem.")}` : added);
    } catch (err) {
      setState({ busy: false, error: `${err.message || err}` });
    }
  }

  const bad = plan?.rows.filter((r) => r.error) || [];
  return (
    <Modal
      wide
      title={t("Import from a CSV")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>{t("Cancel")}</button>
          {plan && (
            <button type="button" className="btn-primary" disabled={state.busy || !plan.valid} onClick={run}>
              {state.busy ? t("Adding...") : t.n(plan.valid, "Add {count} person", "Add {count} people")}
            </button>
          )}
        </>
      }
    >
      <p className="text-sm text-ink-soft">
        {t("One row for each person, with the columns {name}, {role} and {organisation} (leave it empty for In-house). Commas or semicolons both work.", {
          name: <strong>{t("full name")}</strong>,
          role: <strong>{t("role")}</strong>,
          organisation: <strong>{t("organisation")}</strong>,
        })}{" "}
        <button type="button" className="link" onClick={() => download(t("staff-badges-template.csv"), templateCsv(t))}>{t("Download a template")}</button>
      </p>
      <div>
        <label htmlFor="b-csv" className="label">{t("CSV file")}</label>
        <FileField id="b-csv" accept=".csv,.txt,text/csv,text/plain" onChange={choose} />
      </div>
      {state.busy && !plan && <div className="text-sm text-ink-soft">{t("Checking the file...")}</div>}
      {state.error && <div role="alert" className="notice-bad">{state.error}</div>}

      {plan && (
        <div className="space-y-3" role="region" aria-label={t("Check of the file")}>
          <div className={bad.length ? "notice-warn" : "notice-ok"} role="status">
            {bad.length
              ? t.n(plan.valid, "{file}: {count} person can be added, {skipped} with a problem will be skipped.", "{file}: {count} people can be added, {skipped} with a problem will be skipped.", { file: name, skipped: bad.length })
              : t.n(plan.valid, "{file}: {count} person can be added.", "{file}: {count} people can be added.", { file: name })}
          </div>
          <div className="max-h-64 overflow-auto rounded-[var(--radius-control)] ring-1 ring-mist">
            <table className="data-table">
              <thead><tr><th>{t("Line")}</th><th>{t("Person")}</th><th>{t("Result")}</th></tr></thead>
              <tbody>
                {plan.rows.map((r) => (
                  <tr key={r.line}>
                    <td className="tabular-nums text-ink-soft">{r.line}</td>
                    <td>
                      <div className="font-medium break-words">{r.fullName || "—"}</div>
                      <div className="text-xs text-muted break-words">{[r.roleLabel ? t(r.roleLabel) : r.roleText || t("No role"), orgName(r.organisation, t)].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td>{r.error ? <span className="text-bad">{r.error}</span> : <span className="chip-ok">{t("Ready")}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {bad.length > 0 && <button type="button" className="btn-ghost btn-sm" onClick={() => download(t("staff-badges-problems.csv"), errorCsv(plan.rows, t))}>{t("Download the rows with a problem")}</button>}
        </div>
      )}
    </Modal>
  );
}
