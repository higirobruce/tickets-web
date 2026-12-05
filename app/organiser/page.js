"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MagnifyingGlassIcon, PlusIcon } from "@heroicons/react/24/outline";
import { api } from "../lib/api";
import { getSession } from "../lib/session";
import { may } from "../lib/rights";
import Loader from "../components/Loader";
import EventCard from "../components/EventCard";
import Pager from "../components/Pager";
import usePage from "../hooks/usePage";
import { eventPath, eventState, managePath } from "../lib/events";
import { msg } from "../lib/i18n/core";
import { useT } from "../lib/i18n/client";

/**
 * The tabs above the list. "Upcoming" is everything still to come or under way, so drafts and postponed
 * events show there too, labelled on their cards; the last two tabs pick them out.
 */
const TABS = [
  { id: "upcoming", label: msg("Upcoming"), holds: (e, state) => state !== "ended" && state !== "cancelled", empty: msg("No upcoming events.") },
  { id: "past", label: msg("Past"), holds: (e, state) => state === "ended", empty: msg("No past events.") },
  { id: "cancelled", label: msg("Cancelled##tab"), holds: (e, state) => state === "cancelled", empty: msg("No cancelled events.") },
  { id: "postponed", label: msg("Postponed##tab"), holds: (e, state) => state === "postponed", empty: msg("No postponed events.") },
  { id: "drafts", label: msg("Drafts"), holds: (e) => e.published === false, empty: msg("No drafts.") },
];
const PER_PAGE = 12;

export default function Events() {
  const t = useT();
  const [events, setEvents] = useState(null);
  const [error, setError] = useState(null);
  const [user, setUser] = useState(null);
  const [text, setText] = useState("");
  const [tab, setTab] = useState(TABS[0]);

  useEffect(() => {
    setUser(getSession()?.user || null);
    api.get("/events/mine").then(setEvents).catch((err) => setError(`${err.message || err}`));
  }, []);

  const needle = text.trim().toLowerCase();
  const inTab = useMemo(() => (events || []).filter((e) => tab.holds(e, eventState(e))), [events, tab]);
  const matches = (e) => !needle || [e.title, e.artist, e.location, e.owner?.organisation].filter(Boolean).join(" ").toLowerCase().includes(needle);
  const found = useMemo(() => inTab.filter(matches), [inTab, needle]);
  // A search also says where else it matches. The first three tabs hold every event between them.
  const elsewhere = needle
    ? TABS.slice(0, 3)
        .map((other) => [other, (events || []).filter((e) => !inTab.includes(e) && other.holds(e, eventState(e)) && matches(e)).length])
        .filter(([, n]) => n > 0)
    : [];
  const page = usePage(found, PER_PAGE, `${needle}|${tab.id}`);
  const any = Boolean(events?.length);
  const manages = may(user, "events.manage");

  return (
    <main className="page py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="page-title">{t("Events")}</h1>
          {user?.role !== "admin" && user?.organisation && <div className="text-sm text-ink-soft">{user.organisation}</div>}
        </div>
        {manages && (
          <Link href="/organiser/events/new" className="btn-primary">
            <PlusIcon aria-hidden="true" className="size-4" />
            {t("New event")}
          </Link>
        )}
      </div>

      {error && <div className="notice-bad">{error}</div>}
      {!events && !error && <Loader />}

      {events && !any && (
        <div className="card p-10 text-center space-y-2">
          <div className="font-display font-medium text-xl">{t("No events yet")}</div>
          {manages && <p className="text-sm text-ink-soft">{t("Create your first event to start selling tickets. It appears on the home page as soon as it is saved.")}</p>}
          {manages && <Link href="/organiser/events/new" className="btn-primary inline-flex mt-2">{t("Create an event")}</Link>}
        </div>
      )}

      {any && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label={t("Show events")} className="flex flex-wrap gap-1 rounded-3xl bg-surface p-1 ring-1 ring-mist">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={item.id === tab.id}
                onClick={() => setTab(item)}
                className="rounded-full px-4 py-2 text-sm font-medium text-ink-soft cursor-pointer hover:bg-brand-soft aria-pressed:bg-night aria-pressed:text-white"
              >
                {t(item.label)}
                {item.id === tab.id && ` · ${inTab.length}`}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-96">
            <MagnifyingGlassIcon aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-soft" />
            <input
              type="search"
              aria-label={t("Search events or venues")}
              placeholder={t("Search events or venues")}
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="input !rounded-full !pl-11"
            />
          </div>
        </div>
      )}

      {elsewhere.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          {t("Also matching:")}
          {elsewhere.map(([item, n]) => (
            <button key={item.id} type="button" className="btn-ghost btn-sm" onClick={() => setTab(item)}>{t(item.label)} · {n}</button>
          ))}
        </p>
      )}

      {any && found.length === 0 && (
        <div className="card p-6 text-sm text-ink-soft">
          {needle ? (
            <>{elsewhere.length > 0 ? t("No event matches under {tab}.", { tab: t(tab.label) }) : t("No event matches.")} <button type="button" className="link" onClick={() => setText("")}>{t("Clear the search")}</button></>
          ) : (
            t(tab.empty)
          )}
        </div>
      )}

      {found.length > 0 && (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {page.rows.map((event) => (
            <EventCard
              key={event._id}
              event={event}
              href={managePath(event)}
              manage
              actions={
                <>
                  <Link href={managePath(event)} className="btn-secondary btn-sm">{t("Open dashboard")}</Link>
                  {manages && <Link href={`${managePath(event)}/edit`} className="link text-xs px-1.5">{t("Edit")}</Link>}
                  {event.offSale ? (
                    <span className="chip-warn">{t("Off sale: organiser not active")}</span>
                  ) : (
                    event.published !== false && <Link href={eventPath(event)} className="link text-xs px-1.5">{t("Public page")}</Link>
                  )}
                </>
              }
            />
          ))}
        </div>
      )}
      {found.length > 0 && <Pager {...page} onPage={page.setPage} />}
    </main>
  );
}
