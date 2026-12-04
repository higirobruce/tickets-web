"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircleIcon, ExclamationTriangleIcon, XCircleIcon } from "@heroicons/react/24/solid";
import { api } from "../lib/api";
import { eventState } from "../lib/events";
import { formatDateTime } from "../lib/format";

/** A pasted ticket link, or the whole SMS that holds it. */
const LINK = /\/(?:t|tickets)\/(?:(?:validate|show)\/)?([^/?#\s]+)/;
const codeIn = (typed) => (typed.match(LINK)?.[1] ?? typed).replace(/[\s-]/g, "").toUpperCase();
/** Eight letters and digits; tickets from before codes have a number, which may be longer. */
const looksRight = (code) => /^([0-9A-Z]{8}|\d{8,15})$/.test(code);

/** Each answer has its own words, shape and colour, so none rests on colour alone. */
const ANSWERS = {
  unused: { title: "Valid – Not used", Icon: CheckCircleIcon, box: "bg-ok-soft ring-ok/30", tone: "text-ok" },
  used: { title: "Valid – Used", Icon: ExclamationTriangleIcon, box: "bg-warn-soft ring-warn/30", tone: "text-warn" },
  invalid: { title: "Invalid ticket", Icon: XCircleIcon, box: "bg-bad-soft ring-bad/30", tone: "text-bad" },
};

/** A ticket that is good in itself says nothing about whether the event is going ahead. */
const EVENT_NOTES = {
  cancelled: "This event has been cancelled.",
  postponed: "This event has been postponed. Wait for its new date.",
  ended: "This event has ended.",
};

function meaning(answer, event) {
  if (answer.result === "unused") {
    return [`Nobody has entered ${event.title} with this ticket yet.`, "A copy carries the same code: only the first person to show it at the gate gets in."];
  }
  if (answer.result === "used") {
    return [`Someone already entered with this ticket${answer.usedAt ? ` on ${formatDateTime(answer.usedAt)}` : ""}. It cannot be used again.`];
  }
  return [`No ticket for ${event.title} has this code.`, "Check the code, and that this is the right event. Do not pay for a ticket that does not check as valid."];
}

/** "Check a ticket" on an event's public page: is this code a ticket of this event, and was it used? */
export default function TicketCheck({ event }) {
  const [typed, setTyped] = useState("");
  const [answer, setAnswer] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const result = useRef(null);
  const shown = answer && ANSWERS[answer.result];
  const note = answer && answer.result !== "invalid" && EVENT_NOTES[eventState(event)];

  // On a small screen the answer can arrive below the fold.
  useEffect(() => {
    if (answer) result.current.scrollIntoView({ block: "nearest" });
  }, [answer]);

  function type(value) {
    setTyped(value);
    // An answer left standing beside another code would be read as that code's.
    setAnswer(null);
    setError(null);
  }

  async function check(e) {
    e.preventDefault();
    setAnswer(null);
    const code = codeIn(typed.trim());
    if (!code) return setError("Enter the ticket code.");
    if (!looksRight(code)) return setError("A ticket code has 8 letters and numbers, like K7QM-3FXD.");
    setError(null);
    setBusy(true);
    try {
      const res = await api.post(`/events/${event._id}/check`, { code }, { auth: false });
      // Anything but a known answer is a failure, never "invalid".
      if (!ANSWERS[res.result]) throw new Error();
      setAnswer({ ...res, at: new Date() });
    } catch (err) {
      setError(err.status === 429 ? err.message : "The ticket could not be checked. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="check-ticket" aria-labelledby="check-title" className="card scroll-mt-24 space-y-4 p-5 sm:p-6">
      <div className="space-y-1">
        <h2 id="check-title" className="section-title">Check a ticket</h2>
        <p className="text-sm text-ink-soft">See if a ticket for this event is real and not yet used. Checking does not use the ticket.</p>
      </div>
      <form onSubmit={check} noValidate className="space-y-1.5">
        <label htmlFor="check-code" className="label">Ticket code</label>
        <p id="check-hint" className="text-xs text-ink-soft">8 letters and numbers, like K7QM-3FXD. It is on the ticket and in its SMS.</p>
        <div className="flex flex-wrap gap-2">
          <input
            id="check-code"
            type="search"
            className="input min-w-44 flex-1 uppercase tracking-widest"
            value={typed}
            onChange={(e) => type(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            aria-describedby={error ? "check-error check-hint" : "check-hint"}
            aria-invalid={error ? true : undefined}
          />
          <button type="submit" className="btn-secondary max-sm:w-full" disabled={busy}>{busy ? "Checking..." : "Check ticket"}</button>
        </div>
      </form>
      {error && <div id="check-error" role="alert" className="notice-bad">{error}</div>}
      {/* Always here, so that a screen reader hears what appears in it. */}
      <div ref={result} role="status" className="!mt-0">
        {shown && (
          <div className={`mt-4 flex gap-3 rounded-[var(--radius-control)] p-4 ring-1 ring-inset ${shown.box}`}>
            <shown.Icon className={`size-8 shrink-0 ${shown.tone}`} aria-hidden="true" />
            <div className="min-w-0 space-y-2">
              <p className={`font-display text-lg font-semibold leading-tight ${shown.tone}`}>{shown.title}</p>
              {note && <p className="text-sm font-semibold">{note}</p>}
              {meaning(answer, event).map((line) => <p key={line} className="text-sm">{line}</p>)}
              <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
                {answer.ticket && <div className="flex gap-1.5"><dt className="text-ink-soft">Ticket</dt><dd className="font-semibold tabular-nums">{answer.ticket}</dd></div>}
                {answer.package && <div className="flex gap-1.5"><dt className="text-ink-soft">Type</dt><dd className="font-semibold">{answer.package}</dd></div>}
                {/* A screenshot of an old answer proves nothing, so each says when it was given. */}
                <div className="flex gap-1.5"><dt className="text-ink-soft">Checked</dt><dd className="font-semibold tabular-nums">{formatDateTime(answer.at)}</dd></div>
              </dl>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
