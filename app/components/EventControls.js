"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { api } from "@/app/lib/api";
import { EVENT_STATES, endOf, eventState, managePath } from "@/app/lib/events";
import { eventTime } from "@/app/lib/format";
import { msg } from "../lib/i18n/core";
import { useT } from "../lib/i18n/client";
import { useConfirm } from "./Confirm";

const EXPLAIN = {
  upcoming: msg("Tickets are on sale until the event ends."),
  ongoing: msg("The event is under way. Tickets are on sale until it ends."),
  ended: msg("The event is over and ticket sales are closed. To reopen them, save a later end time."),
  postponed: msg("Ticket sales are closed. Save a new start date to put the event back on sale."),
  cancelled: msg("Ticket sales are closed."),
};

/**
 * The things only a person can say about an event: that it is postponed or cancelled, and taking that
 * back. Each is confirmed first (render `dialog`). Its state otherwise follows its dates.
 */
export function useEventActions(event, onChanged) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [ask, dialog] = useConfirm();

  async function act(action, question) {
    if ((await ask(question)) === null) return;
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

  return {
    busy,
    error,
    dialog,
    postpone: () => act("postpone", { title: t("Postpone {title}?", { title: event.title }), text: t("Ticket sales stop until you save a new start date. Tickets already sold stay valid. Buyers are not told automatically."), action: t("Postpone event"), back: t("Keep the date") }),
    cancel: () => act("cancel", { title: t("Cancel {title}?", { title: event.title }), text: t("Ticket sales stop and the event shows as cancelled. Buyers are not told or refunded automatically."), action: t("Cancel event"), back: t("Keep event"), danger: true }),
    resume: () => act("resume", { title: t("Put {title} back on?", { title: event.title }), text: t("Ticket sales open again."), action: t("Put it back on") }),
  };
}

/** "Updated just now", "Updated 3 min ago": kept current while the screen is open. */
export function Updated({ at, onRefresh }) {
  const t = useT();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [at]);
  if (!at) return null;
  const minutes = Math.floor((now - at.getTime()) / 60000);
  return (
    <span className="text-[13px] text-muted whitespace-nowrap">
      {minutes < 1 ? t("Updated just now") : t("Updated {count} min ago", { count: minutes })}
      {onRefresh && <> · <button type="button" className="link" onClick={onRefresh}>{t("Refresh")}</button></>}
    </span>
  );
}

/** The strip under the event's name: its state and dates, what that means for sales, and how fresh the figures are. */
export function EventStatus({ event, actions, refreshedAt, onRefresh, manages = true }) {
  const t = useT();
  const state = eventState(event);
  const end = endOf(event);
  const over = end <= new Date();
  const sameDay = eventTime(event.date).isSame(eventTime(end), "day");
  const until = t.date(end, sameDay ? "HH:mm" : "ddd D MMM, HH:mm");

  return (
    <section aria-label={t("Event status")} className="card px-5 py-3.5 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm">
      <span className={EVENT_STATES[state].chip}>{t(EVENT_STATES[state].label)}</span>
      <span className="font-medium">{t.date(event.date)} → {until}</span>
      <span className="text-ink-soft">{t(EXPLAIN[state])}</span>
      {manages && state === "postponed" && <Link href={`${managePath(event)}/edit`} className="btn-primary btn-sm">{t("Set new date")}</Link>}
      {manages && state === "postponed" && !over && <button type="button" className="btn-ghost btn-sm" disabled={actions.busy} onClick={actions.resume}>{t("Undo postponement")}</button>}
      {manages && state === "cancelled" && !over && <button type="button" className="btn-ghost btn-sm" disabled={actions.busy} onClick={actions.resume}>{t("Undo cancellation")}</button>}
      <span className="ml-auto"><Updated at={refreshedAt} onRefresh={onRefresh} /></span>
      {actions.error && <div role="alert" className="notice-bad w-full">{actions.error}</div>}
    </section>
  );
}

/** Postpone, duplicate and cancel, behind "More" so none of them is pressed by accident. */
export function MoreMenu({ event, actions }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const state = eventState(event);
  const live = state === "upcoming" || state === "ongoing";
  const cancellable = live || state === "postponed";

  useEffect(() => {
    if (!open) return;
    const outside = (e) => { if (!root.current.contains(e.target)) setOpen(false); };
    const escape = (e) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      root.current.querySelector("button").focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const row = "block w-full rounded-lg px-3 py-2.5 text-left text-sm cursor-pointer hover:bg-brand-soft";
  const choose = (action) => () => { setOpen(false); action(); };

  return (
    <div ref={root} className="relative">
      <button type="button" className="btn-ghost !text-ink" aria-expanded={open} disabled={actions.busy} onClick={() => setOpen(!open)}>
        {t("More")}
        <ChevronDownIcon aria-hidden="true" className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="card absolute left-0 z-20 mt-2 w-52 p-1.5 shadow-lg sm:left-auto sm:right-0">
          {live && <button type="button" className={row} onClick={choose(actions.postpone)}>{t("Postpone event")}</button>}
          <Link href={`/organiser/events/new?from=${event.slug || event._id}`} className={row}>{t("Duplicate event")}</Link>
          {cancellable && (
            <div className="mt-1 border-t border-hair pt-1">
              <button type="button" className={`${row} font-medium text-bad`} onClick={choose(actions.cancel)}>{t("Cancel event…")}</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
