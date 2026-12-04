"use client";
import { useRef, useState } from "react";
import { api } from "../../lib/api";
import { TEMPLATE_CSV, download, errorCsv, readCsvFile } from "../../lib/badges";
import Modal from "../Modal";

/**
 * Many people from a CSV. The file is checked first and every row is shown with what will happen to it;
 * nothing is made until the organiser says so, and the rows with a problem come back as a file to fix.
 */
export default function ImportPanel({ event, onImported, onClose }) {
  const [csv, setCsv] = useState(null);
  const [name, setName] = useState("");
  const [plan, setPlan] = useState(null);
  const [state, setState] = useState({ busy: false, error: null });
  const input = useRef(null);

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
      if (input.current) input.current.value = "";
      setState({ busy: false, error: null });
      onImported(`Added ${res.created} ${res.created === 1 ? "person" : "people"}${res.skipped ? `. Skipped ${res.skipped} with a problem.` : "."}`);
    } catch (err) {
      setState({ busy: false, error: `${err.message || err}` });
    }
  }

  const bad = plan?.rows.filter((r) => r.error) || [];
  return (
    <Modal
      wide
      title="Import from a CSV"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          {plan && (
            <button type="button" className="btn-primary" disabled={state.busy || !plan.valid} onClick={run}>
              {state.busy ? "Adding..." : `Add ${plan.valid} ${plan.valid === 1 ? "person" : "people"}`}
            </button>
          )}
        </>
      }
    >
      <p className="text-sm text-ink-soft">
        One row for each person, with the columns <strong>full name</strong>, <strong>role</strong> and <strong>organisation</strong> (leave it empty for In-house). Commas or semicolons both work.{" "}
        <button type="button" className="link" onClick={() => download("staff-badges-template.csv", TEMPLATE_CSV)}>Download a template</button>
      </p>
      <div>
        <label htmlFor="b-csv" className="label">CSV file</label>
        <input id="b-csv" ref={input} type="file" accept=".csv,.txt,text/csv,text/plain" onChange={choose} className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-brand-soft file:px-4 file:py-2 file:text-sm file:font-medium file:text-brand" />
      </div>
      {state.busy && !plan && <div className="text-sm text-ink-soft">Checking the file...</div>}
      {state.error && <div role="alert" className="notice-bad">{state.error}</div>}

      {plan && (
        <div className="space-y-3" role="region" aria-label="Check of the file">
          <div className={bad.length ? "notice-warn" : "notice-ok"} role="status">
            {name}: {plan.valid} {plan.valid === 1 ? "person" : "people"} can be added{bad.length ? `, ${bad.length} with a problem will be skipped` : ""}.
          </div>
          <div className="max-h-64 overflow-auto rounded-[var(--radius-control)] ring-1 ring-mist">
            <table className="data-table">
              <thead><tr><th>Line</th><th>Person</th><th>Result</th></tr></thead>
              <tbody>
                {plan.rows.map((r) => (
                  <tr key={r.line}>
                    <td className="tabular-nums text-ink-soft">{r.line}</td>
                    <td>
                      <div className="font-medium break-words">{r.fullName || "—"}</div>
                      <div className="text-xs text-muted break-words">{[r.roleLabel || r.roleText || "No role", r.organisation].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td>{r.error ? <span className="text-bad">{r.error}</span> : <span className="chip-ok">Ready</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {bad.length > 0 && <button type="button" className="btn-ghost btn-sm" onClick={() => download("staff-badges-problems.csv", errorCsv(plan.rows))}>Download the rows with a problem</button>}
        </div>
      )}
    </Modal>
  );
}
