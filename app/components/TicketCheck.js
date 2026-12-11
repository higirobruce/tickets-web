"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircleIcon, ExclamationTriangleIcon, XCircleIcon } from "@heroicons/react/24/solid";
import { api } from "../lib/api";
import { eventState } from "../lib/events";
import { msg } from "../lib/i18n/core";
import { useT } from "../lib/i18n/client";

/** A pasted ticket link, or the whole SMS that holds it. */
const LINK = /\/(?:t|tickets)\/(?:(?:validate|show)\/)?([^/?#\s]+)/;
const codeIn = (typed) => (typed.match(LINK)?.[1] ?? typed).replace(/[\s-]/g, "").toUpperCase();
/** Eight letters and digits; tickets from before codes have a number, which may be longer. */
const looksRight = (code) => /^([0-9A-Z]{8}|\d{8,15})$/.test(code);

/** Each answer has its own words, shape and colour, so none rests on colour alone. */
const ANSWERS = {
  unused: { title: msg("Valid – Not used"), Icon: CheckCircleIcon, box: "bg-ok-soft ring-ok/30", tone: "text-ok" },
  // A ticket for several people with some of them in: still good, so not the warning of a used one.
  partly: { title: msg("Valid – Partly used"), Icon: CheckCircleIcon, box: "bg-ok-soft ring-ok/30", tone: "text-ok" },
  used: { title: msg("Valid – Used"), Icon: ExclamationTriangleIcon, box: "bg-warn-soft ring-warn/30", tone: "text-warn" },
  reversed: { title: msg("Cancelled ticket"), Icon: XCircleIcon, box: "bg-bad-soft ring-bad/30", tone: "text-bad" },
  invalid: { title: msg("Invalid ticket"), Icon: XCircleIcon, box: "bg-bad-soft ring-bad/30", tone: "text-bad" },
};

/** A ticket that is good in itself says nothing about whether the event is going ahead. */
const EVENT_NOTES = {
  cancelled: msg("This event has been cancelled."),
  postponed: msg("This event has been postponed. Wait for its new date."),
  ended: msg("This event has ended."),
};

/** A ticket that admits several people says how many came in; the others have nothing to add. */
function groupMeaning(answer, event, t) {
  const { admits, entered } = answer;
  if (answer.result === "unused") {
    return entered
      ? [t("{entered} of {admits} people have entered {title} with this ticket. {left} can still enter.", { entered, admits, title: event.title, left: admits - entered }), t("A copy carries the same code: the gate lets in no more than {admits} people in all.", { admits })]
      : [t("Nobody has entered {title} with this ticket yet. It admits {admits} people.", { title: event.title, admits }), t("A copy carries the same code: the gate lets in no more than {admits} people in all.", { admits })];
  }
  return [answer.usedAt
    ? t("All {admits} people have already entered with this ticket. The last on {date}. It cannot be used again.", { admits, date: t.date(answer.usedAt) })
    : t("All {admits} people have already entered with this ticket. It cannot be used again.", { admits })];
}

function meaning(answer, event, t) {
  if (answer.result === "reversed") return [t("The payment for this ticket was reversed, so it will not be accepted at the gate."), t("Do not pay for a ticket that does not check as valid.")];
  if (answer.admits > 1 && answer.result !== "invalid") return groupMeaning(answer, event, t);
  if (answer.result === "unused") {
    return [t("Nobody has entered {title} with this ticket yet.", { title: event.title }), t("A copy carries the same code: only the first person to show it at the gate gets in.")];
  }
  if (answer.result === "used") {
    return [answer.usedAt
      ? t("Someone already entered with this ticket on {date}. It cannot be used again.", { date: t.date(answer.usedAt) })
      : t("Someone already entered with this ticket. It cannot be used again.")];
  }
  return [t("No ticket for {title} has this code.", { title: event.title }), t("Check the code, and that this is the right event. Do not pay for a ticket that does not check as valid.")];
}

/** "Check a ticket" on an event's public page: is this code a ticket of this event, and was it used? */
export default function TicketCheck({ event }) {
  const t = useT();
  const [typed, setTyped] = useState("");
  const [answer, setAnswer] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const result = useRef(null);
  const shown = answer && ANSWERS[answer.result === "unused" && answer.entered > 0 ? "partly" : answer.result];
  const note = answer && answer.result !== "invalid" && answer.result !== "reversed" && EVENT_NOTES[eventState(event)];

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
    if (!code) return setError(t("Enter the ticket code."));
    if (!looksRight(code)) return setError(t("A ticket code has 8 letters and numbers, like K7QM-3FXD."));
    setError(null);
    setBusy(true);
    try {
      const res = await api.post(`/events/${event._id}/check`, { code }, { auth: false });
      // Anything but a known answer is a failure, never "invalid".
      if (!ANSWERS[res.result]) throw new Error();
      setAnswer({ ...res, at: new Date() });
    } catch (err) {
      setError(err.status === 429 ? err.message : t("The ticket could not be checked. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="check-ticket" aria-labelledby="check-title" className="card scroll-mt-24 space-y-4 p-5 sm:p-6">
      <div className="space-y-1">
        <h2 id="check-title" className="section-title">{t("Check a ticket")}</h2>
        <p className="text-sm text-ink-soft">{t("See if a ticket for this event is real and not yet used. Checking does not use the ticket.")}</p>
      </div>
      <form onSubmit={check} noValidate className="space-y-1.5">
        <label htmlFor="check-code" className="label">{t("Ticket code")}</label>
        <p id="check-hint" className="text-xs text-ink-soft">{t("8 letters and numbers, like K7QM-3FXD. It is on the ticket and in its SMS.")}</p>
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
          <button type="submit" className="btn-secondary max-sm:w-full" disabled={busy}>{busy ? t("Checking...") : t("Check ticket")}</button>
        </div>
      </form>
      {error && <div id="check-error" role="alert" className="notice-bad">{error}</div>}
      {/* Always here, so that a screen reader hears what appears in it. */}
      <div ref={result} role="status" className="!mt-0">
        {shown && (
          <div className={`mt-4 flex gap-3 rounded-[var(--radius-control)] p-4 ring-1 ring-inset ${shown.box}`}>
            <shown.Icon className={`size-8 shrink-0 ${shown.tone}`} aria-hidden="true" />
            <div className="min-w-0 space-y-2">
              <p className={`font-display text-lg font-semibold leading-tight ${shown.tone}`}>{t(shown.title)}</p>
              {note && <p className="text-sm font-semibold">{t(note)}</p>}
              {meaning(answer, event, t).map((line) => <p key={line} className="text-sm">{line}</p>)}
              <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
                {answer.ticket && <div className="flex gap-1.5"><dt className="text-ink-soft">{t("Ticket")}</dt><dd className="font-semibold tabular-nums">{answer.ticket}</dd></div>}
                {answer.package && <div className="flex gap-1.5"><dt className="text-ink-soft">{t("Type")}</dt><dd className="font-semibold">{answer.package}</dd></div>}
                {answer.admits > 1 && <div className="flex gap-1.5"><dt className="text-ink-soft">{t("Entered")}</dt><dd className="font-semibold tabular-nums">{t("{entered} of {admits}", { entered: answer.entered, admits: answer.admits })}</dd></div>}
                {/* A screenshot of an old answer proves nothing, so each says when it was given. */}
                <div className="flex gap-1.5"><dt className="text-ink-soft">{t("Checked")}</dt><dd className="font-semibold tabular-nums">{t.date(answer.at)}</dd></div>
              </dl>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
