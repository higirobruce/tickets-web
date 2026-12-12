"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { download } from "../lib/badges";
import Modal from "./Modal";
import { useT } from "../lib/i18n/client";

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
const tickets = (t, n) => t.n(n, "{count} ticket", "{count} tickets");
const sheetsOf = (t, n) => t.n(n, "{count} A4 sheet", "{count} A4 sheets");

/** The PDF as it will come out, looked at before any paper is used. */
function Preview({ pdf, onDownload, onClose }) {
  const t = useT();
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
      title={t.n(pdf.tickets, "Print {count} ticket", "Print {count} tickets")}
      subtitle={t("{sheets}, up to 4 tickets on each", { sheets: sheetsOf(t, pdf.sheets) })}
      onClose={onClose}
      footer={
        <>
          {inPage ? (
            <>
              <button type="button" className="btn-ghost mr-auto" onClick={onClose}>{t("Close")}</button>
              <button type="button" className="btn-secondary" onClick={onDownload}>{t("Download PDF")}</button>
              <button type="button" className="btn-primary" onClick={print}>{t("Print")}</button>
            </>
          ) : (
            <>
              <a href={pdf.url} target="_blank" rel="noopener" className="btn-secondary">{t("Open PDF")}</a>
              <button type="button" className="btn-primary" onClick={onDownload}>{t("Download PDF")}</button>
            </>
          )}
        </>
      }
    >
      {inPage
        ? <iframe ref={frame} title={t("Tickets to print")} src={`${pdf.url}#toolbar=0&navpanes=0&view=Fit`} className="block h-[60vh] w-full rounded-[var(--radius-control)] bg-mist ring-1 ring-line" />
        : <p className="text-sm text-ink-soft">{t("The PDF is ready. Open it to look through the tickets before you print.")}</p>}
      <p className="text-xs text-muted">{t("Print at 100% (actual size), then cut along the dotted lines.")}</p>
    </Modal>
  );
}

/** Asks why before complimentary tickets are cancelled, and says what will happen. It cannot be undone. */
function CancelDialog({ count, busy, error, onCancel, onClose }) {
  const t = useT();
  const [reason, setReason] = useState("");
  const ready = reason.trim().length >= 5;
  return (
    <Modal
      title={t.n(count, "Cancel {count} ticket?", "Cancel {count} tickets?")}
      subtitle={t("This cannot be undone. To fix a mistake, issue a correct ticket afterwards.")}
      onClose={busy ? () => {} : onClose}
      footer={
        <>
          <button type="button" className="btn-ghost mr-auto" disabled={busy} onClick={onClose}>{t("Keep them")}</button>
          <button type="button" className="btn-danger" disabled={busy || !ready} onClick={() => onCancel(reason.trim())}>{busy ? t("Cancelling...") : t.n(count, "Cancel {count} ticket", "Cancel {count} tickets")}</button>
        </>
      }
    >
      <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">
        <li>{t("They stop working: the gate will turn them away.")}</li>
        <li>{t("The places go back on sale, and they no longer count.")}</li>
        <li>{t("Whoever received them by SMS or email is told they were cancelled.")}</li>
      </ul>
      <label htmlFor="cancel-reason" className="label">{t("Why are they cancelled?")}</label>
      <textarea id="cancel-reason" className="input min-h-20" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("Issued to the wrong person")} autoFocus />
      {error && <div role="alert" className="notice-bad">{error}</div>}
    </Modal>
  );
}

const MOST = 400; // tickets in one PDF, as the server allows

/**
 * What can be done with the ticked tickets, held at the bottom of the screen while the list is long:
 * how many and on how many sheets, tick every one the search leaves, untick, and print.
 */
export default function TicketPrintBar({ event, chosen, matching, query, onChosen, onRefused }) {
  const [cancelling, setCancelling] = useState(false); // the cancel dialog is open
  const [cancelError, setCancelError] = useState("");
  const t = useT();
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
    const dropped = t.n(n - still.size, "{count} ticket could no longer be printed and was unticked.", "{count} tickets could no longer be printed and were unticked.");
    setMessage({ of: still, error: still.size ? `${dropped} ${t("Print again.")}` : dropped });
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

  async function cancel(reason) {
    setBusy("cancel");
    setCancelError("");
    const ids = [...chosen];
    try {
      const res = await api.post(`/events/${event}/tickets/cancel`, { ids, reason });
      setCancelling(false);
      const none = new Set();
      onChosen(none);
      setMessage({ of: none, printed: t.n(res.cancelled, "{count} ticket cancelled.", "{count} tickets cancelled.") });
      onRefused();
    } catch (err) {
      setCancelError(`${err.message || err}`);
      // Some may have been used since they were ticked: untick those so the list is right again.
      const still = await api.get(`/events/${event}/tickets/printable`).then((r) => new Set(r.ids)).catch(() => null);
      if (still && ids.some((id) => !still.has(id))) { onChosen(new Set(ids.filter((id) => still.has(id)))); onRefused(); }
    } finally {
      setBusy(null);
    }
  }

  function save() {
    download(t("complimentary-tickets.pdf"), pdf.blob);
    setMessage({ of: chosen, printed: t("Saved a PDF of {tickets} on {sheets}. Open it and print at 100% (actual size), then cut along the dotted lines.", { tickets: tickets(t, pdf.tickets), sheets: sheetsOf(t, pdf.sheets) }) });
    setPdf(null);
  }

  if (!n && !shown) return null;
  return (
    <>
    {cancelling && <CancelDialog count={n} busy={busy === "cancel"} error={cancelError} onCancel={cancel} onClose={() => setCancelling(false)} />}
    {pdf && <Preview pdf={pdf} onDownload={save} onClose={() => setPdf(null)} />}
    <div role="region" aria-label={t("Print tickets")} className="sticky bottom-3 z-10 space-y-2 rounded-[var(--radius-control)] bg-surface p-3 shadow-lg ring-1 ring-brand/40">
      {shown?.error && <div role="alert" className="notice-bad">{shown.error}</div>}
      {shown?.printed && <div role="status" className="notice-ok">{shown.printed}</div>}
      {n > MOST && <div role="status" className="notice-warn">{t("One PDF holds up to {count} tickets. Search for a name to print them in parts.", { count: MOST })}</div>}
      {n > 0 && <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span aria-live="polite" className="font-semibold tabular-nums">{t.n(n, "{count} ticket selected", "{count} tickets selected")} <span className="font-normal text-muted">· {sheetsOf(t, sheets)}</span></span>
          {matching > n && <button type="button" className="link" disabled={Boolean(busy)} onClick={all}>{t("Select all {count}", { count: matching })}</button>}
          <button type="button" className="link" onClick={() => onChosen(new Set())}>{t("Clear")}</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost btn-sm" disabled={Boolean(busy)} onClick={() => { setCancelError(""); setCancelling(true); }}>{t("Cancel tickets")}</button>
        <button type="button" className="btn-primary btn-sm" disabled={Boolean(busy) || n > MOST} onClick={preview}>{busy === "print" ? t("Making the preview...") : t.n(n, "Preview and print {count} ticket", "Preview and print {count} tickets")}</button>
        </div>
      </div>}
    </div>
    </>
  );
}
