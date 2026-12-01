"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "@/app/lib/api";
import { EVENT_STATES, endOf, eventState, managePath } from "@/app/lib/events";
import { formatRange } from "@/app/lib/format";

const EXPLAIN = {
  upcoming: "Tickets are on sale until the event ends.",
  ongoing: "The event is under way. Tickets are on sale until it ends.",
  ended: "The event is over and ticket sales are closed. To reopen them, save a later end time.",
  postponed: "Ticket sales are closed. Save a new start date to put the event back on sale.",
  cancelled: "Ticket sales are closed.",
};

/** The event's state, which follows its dates, and the two things only a person can say about it. */
export default function EventControls({ event, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const state = eventState(event);
  const over = endOf(event) <= new Date();

  async function act(action, question) {
    if (!window.confirm(question)) return;
    setBusy(true);
    setError(null);
    try {
      await api.post(`/events/${event._id}/status`, { action });
      await onChanged();
    } catch (err) {
      setError(`${err.message || err}`);
    } finally {
      setBusy(false);
    }
  }

  const button = (label, action, question) => (
    <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => act(action, question)}>{label}</button>
  );
  const resume = () => `Put ${event.title} back on? Ticket sales open again.`;

  return (
    <section aria-label="Event status" className="card p-5 flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className={EVENT_STATES[state].chip}>{EVENT_STATES[state].label}</span>
          <span className="text-sm font-medium">{formatRange(event.date, endOf(event))}</span>
        </div>
        <p className="text-sm text-ink-soft">{EXPLAIN[state]}</p>
        {error && <div role="alert" className="notice-bad">{error}</div>}
      </div>
      <div className="flex flex-wrap gap-2">
        {state === "postponed" && <Link href={`${managePath(event)}/edit`} className="btn-primary btn-sm">Set new date</Link>}
        {(state === "upcoming" || state === "ongoing") &&
          button("Postpone", "postpone", `Postpone ${event.title}? Ticket sales stop until you save a new start date. Tickets already sold stay valid. Buyers are not told automatically.`)}
        {(state === "upcoming" || state === "ongoing" || state === "postponed") &&
          button("Cancel event", "cancel", `Cancel ${event.title}? Ticket sales stop and the event shows as cancelled. Buyers are not told or refunded automatically.`)}
        {state === "postponed" && !over && button("Undo postponement", "resume", resume())}
        {state === "cancelled" && !over && button("Undo cancellation", "resume", resume())}
      </div>
    </section>
  );
}
