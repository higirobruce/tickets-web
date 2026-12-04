"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { download } from "../lib/badges";
import Modal from "./Modal";

/** Complimentary tickets that nobody has used may be printed on paper; paid ones never. */
export const canPrint = (ticket) => Boolean(ticket.complimentary) && ticket.status === "pending";

/** A checkbox in the ticket table. `some` shows that only part of what it stands for is ticked. */
export function Tick({ label, checked, some = false, disabled, onChange }) {
  const box = useRef(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = some;
  }, [some]);
  return <input ref={box} type="checkbox" aria-label={label} className="size-4 cursor-pointer accent-brand align-middle disabled:cursor-default" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />;
}

/** Phones and tablets show a PDF inside a page badly or not at all, so there it is opened on its own. */
const showsPdfInPage = () => navigator.pdfViewerEnabled !== false && !window.matchMedia("(pointer: coarse)").matches;
const FILE = "complimentary-tickets.pdf";

/** The PDF as it will come out, looked at before any paper is used. */
function Preview({ pdf, onDownload, onClose }) {
  const frame = useRef(null);
  const inPage = showsPdfInPage();

  function print() {
    try {
      frame.current.contentWindow.focus();
      frame.current.contentWindow.print();
    } catch {
      window.open(pdf.url, "_blank"); // a browser that will not print from inside the page
    }
  }

  return (
    <Modal
      wide
      title={`Print ${count(pdf.tickets, "ticket")}`}
      subtitle={`${count(pdf.sheets, "A4 sheet")}, up to 4 tickets on each`}
      onClose={onClose}
      footer={
        <>
          {inPage ? (
            <>
              <button type="button" className="btn-ghost mr-auto" onClick={onClose}>Close</button>
              <button type="button" className="btn-secondary" onClick={onDownload}>Download PDF</button>
              <button type="button" className="btn-primary" onClick={print}>Print</button>
            </>
          ) : (
            <>
              <a href={pdf.url} target="_blank" rel="noopener" className="btn-secondary">Open PDF</a>
              <button type="button" className="btn-primary" onClick={onDownload}>Download PDF</button>
            </>
          )}
        </>
      }
    >
      {inPage
        ? <iframe ref={frame} title="Tickets to print" src={`${pdf.url}#toolbar=0&navpanes=0&view=Fit`} className="block h-[60vh] w-full rounded-[var(--radius-control)] bg-mist ring-1 ring-line" />
        : <p className="text-sm text-ink-soft">The PDF is ready. Open it to look through the tickets before you print.</p>}
      <p className="text-xs text-muted">Print at 100% (actual size), then cut along the dotted lines.</p>
    </Modal>
  );
}

const count = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
const MOST = 400; // tickets in one PDF, as the server allows

/**
 * What can be done with the ticked tickets, held at the bottom of the screen while the list is long:
 * how many and on how many sheets, tick every one the search leaves, untick, and print.
 */
export default function TicketPrintBar({ event, chosen, matching, query, onChosen, onRefused }) {
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState(null); // { of: the ticks it is about, error or printed }
  const [pdf, setPdf] = useState(null); // { blob, url, tickets, sheets }: made, and being looked at
  // The file is held in memory only while it is on screen.
  useEffect(() => () => { if (pdf) URL.revokeObjectURL(pdf.url); }, [pdf]);
  const n = chosen.size;
  const sheets = Math.ceil(n / 4);
  // A message goes once the ticks change.
  const shown = message?.of === chosen ? message : null;

  const where = () => new URLSearchParams(Object.entries(query).filter(([, v]) => v)).toString();

  async function all() {
    setBusy("all");
    setMessage(null);
    try {
      const { ids } = await api.get(`/events/${event}/tickets/printable?${where()}`);
      onChosen(new Set([...chosen, ...ids]));
    } catch (err) {
      setMessage({ of: chosen, error: `${err.message || err}` });
    } finally {
      setBusy(null);
    }
  }

  /** After a refusal: unticks any ticket that has been used since it was ticked, and says so. */
  async function dropUsed(refusal) {
    const ids = await api.get(`/events/${event}/tickets/printable`).then((res) => new Set(res.ids)).catch(() => null);
    const still = ids && new Set([...chosen].filter((id) => ids.has(id)));
    if (!still || still.size === n) return setMessage({ of: chosen, error: refusal });
    onChosen(still);
    setMessage({ of: still, error: `${count(n - still.size, "ticket")} could no longer be printed and ${n - still.size === 1 ? "was" : "were"} unticked.${still.size ? " Print again." : ""}` });
    onRefused();
  }

  async function preview() {
    setBusy("print");
    setMessage(null);
    try {
      const file = await api.blob(`/events/${event}/tickets/print`, { method: "POST", body: { ids: [...chosen] } });
      setPdf({ blob: file, url: URL.createObjectURL(file), tickets: n, sheets });
    } catch (err) {
      await dropUsed(`${err.message || err}`);
    } finally {
      setBusy(null);
    }
  }

  function save() {
    download(FILE, pdf.blob);
    setMessage({ of: chosen, printed: `Saved a PDF of ${count(pdf.tickets, "ticket")} on ${count(pdf.sheets, "A4 sheet")}. Open it and print at 100% (actual size), then cut along the dotted lines.` });
    setPdf(null);
  }

  if (!n && !shown) return null;
  return (
    <>
    {pdf && <Preview pdf={pdf} onDownload={save} onClose={() => setPdf(null)} />}
    <div role="region" aria-label="Print tickets" className="sticky bottom-3 z-10 space-y-2 rounded-[var(--radius-control)] bg-surface p-3 shadow-lg ring-1 ring-brand/40">
      {shown?.error && <div role="alert" className="notice-bad">{shown.error}</div>}
      {shown?.printed && <div role="status" className="notice-ok">{shown.printed}</div>}
      {n > MOST && <div role="status" className="notice-warn">One PDF holds up to {MOST} tickets. Search for a name to print them in parts.</div>}
      {n > 0 && <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span aria-live="polite" className="font-semibold tabular-nums">{count(n, "ticket")} selected <span className="font-normal text-muted">· {count(sheets, "A4 sheet")}</span></span>
          {matching > n && <button type="button" className="link" disabled={Boolean(busy)} onClick={all}>Select all {matching}</button>}
          <button type="button" className="link" onClick={() => onChosen(new Set())}>Clear</button>
        </div>
        <button type="button" className="btn-primary btn-sm" disabled={Boolean(busy) || n > MOST} onClick={preview}>{busy === "print" ? "Making the preview..." : `Preview and print ${count(n, "ticket")}`}</button>
      </div>}
    </div>
    </>
  );
}
