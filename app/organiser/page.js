"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MagnifyingGlassIcon, PlusIcon } from "@heroicons/react/24/outline";
import { api } from "../lib/api";
import { getSession } from "../lib/session";
import Loader from "../components/Loader";
import EventCard from "../components/EventCard";
import Pager from "../components/Pager";
import usePage from "../hooks/usePage";
import { eventPath, eventState, managePath } from "../lib/events";

/**
 * The tabs above the list. "Upcoming" is everything still to come or under way, so drafts and postponed
 * events show there too, labelled on their cards; the last two tabs pick them out.
 */
const TABS = [
  { id: "upcoming", label: "Upcoming", holds: (e, state) => state !== "ended" && state !== "cancelled", empty: "No upcoming events." },
  { id: "past", label: "Past", holds: (e, state) => state === "ended", empty: "No past events." },
  { id: "cancelled", label: "Cancelled", holds: (e, state) => state === "cancelled", empty: "No cancelled events." },
  { id: "postponed", label: "Postponed", holds: (e, state) => state === "postponed", empty: "No postponed events." },
  { id: "drafts", label: "Drafts", holds: (e) => e.published === false, empty: "No drafts." },
];
const PER_PAGE = 12;

export default function Events() {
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
        .map((t) => [t, (events || []).filter((e) => !inTab.includes(e) && t.holds(e, eventState(e)) && matches(e)).length])
        .filter(([, n]) => n > 0)
    : [];
  const page = usePage(found, PER_PAGE, `${needle}|${tab.id}`);
  const any = Boolean(events?.length);

  return (
    <main className="page py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="page-title">Events</h1>
          {user?.role !== "admin" && user?.organisation && <div className="text-sm text-ink-soft">{user.organisation}</div>}
        </div>
        <Link href="/organiser/events/new" className="btn-primary">
          <PlusIcon aria-hidden="true" className="size-4" />
          New event
        </Link>
      </div>

      {error && <div className="notice-bad">{error}</div>}
      {!events && !error && <Loader />}

      {events && !any && (
        <div className="card p-10 text-center space-y-2">
          <div className="font-display font-medium text-xl">No events yet</div>
          <p className="text-sm text-ink-soft">Create your first event to start selling tickets. It appears on the home page as soon as it is saved.</p>
          <Link href="/organiser/events/new" className="btn-primary inline-flex mt-2">Create an event</Link>
        </div>
      )}

      {any && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Show events" className="flex flex-wrap gap-1 rounded-3xl bg-surface p-1 ring-1 ring-mist">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={t.id === tab.id}
                onClick={() => setTab(t)}
                className="rounded-full px-4 py-2 text-sm font-medium text-ink-soft cursor-pointer hover:bg-brand-soft aria-pressed:bg-night aria-pressed:text-white"
              >
                {t.label}
                {t.id === tab.id && ` · ${inTab.length}`}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-96">
            <MagnifyingGlassIcon aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink-soft" />
            <input
              type="search"
              aria-label="Search events or venues"
              placeholder="Search events or venues"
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
          Also matching:
          {elsewhere.map(([t, n]) => (
            <button key={t.id} type="button" className="btn-ghost btn-sm" onClick={() => setTab(t)}>{t.label} · {n}</button>
          ))}
        </p>
      )}

      {any && found.length === 0 && (
        <div className="card p-6 text-sm text-ink-soft">
          {needle ? (
            <>No event matches{elsewhere.length > 0 ? ` under ${tab.label}` : ""}. <button type="button" className="link" onClick={() => setText("")}>Clear the search</button></>
          ) : (
            tab.empty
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
                  <Link href={managePath(event)} className="btn-secondary btn-sm">Open dashboard</Link>
                  <Link href={`${managePath(event)}/edit`} className="link text-xs px-1.5">Edit</Link>
                  {event.offSale ? (
                    <span className="chip-warn">Off sale: organiser not active</span>
                  ) : (
                    event.published !== false && <Link href={eventPath(event)} className="link text-xs px-1.5">Public page</Link>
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
