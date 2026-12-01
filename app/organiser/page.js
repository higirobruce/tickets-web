"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import { getSession } from "../lib/session";
import Loader from "../components/Loader";
import EventCard from "../components/EventCard";
import Pager from "../components/Pager";
import { FilterField, SearchField } from "../components/ListTools";
import usePage from "../hooks/usePage";
import { eventPath, eventState, managePath } from "../lib/events";

const SHOW = [["", "All events"], ["upcoming", "Upcoming"], ["ended", "Ended"], ["off", "Postponed or cancelled"], ["draft", "Drafts"]];
const TOOLS_FROM = 7; // below this many events, the grid needs no search
const PER_PAGE = 12;

/** Whether an event belongs under a filter of the drop-down. */
function inFilter(event, show) {
  const state = eventState(event);
  if (show === "draft") return event.published === false;
  if (show === "upcoming") return state === "upcoming" || state === "ongoing";
  if (show === "ended") return state === "ended";
  if (show === "off") return state === "postponed" || state === "cancelled";
  return true;
}

export default function MyEvents() {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState(null);
  const [user, setUser] = useState(null);
  const [text, setText] = useState("");
  const [show, setShow] = useState("");

  useEffect(() => {
    setUser(getSession()?.user || null);
    api.get("/events/mine").then(setEvents).catch((err) => setError(`${err.message || err}`));
  }, []);

  const needle = text.trim().toLowerCase();
  const found = useMemo(
    () => (events || []).filter((e) =>
      inFilter(e, show) && (!needle || [e.title, e.artist, e.location, e.owner?.organisation].filter(Boolean).join(" ").toLowerCase().includes(needle))),
    [events, needle, show]
  );
  const page = usePage(found, PER_PAGE, `${needle}|${show}`);
  const tools = (events?.length || 0) >= TOOLS_FROM;

  return (
    <main className="page py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">{user?.role === "admin" ? "All events" : "My events"}</h1>
          {user?.organisation && <div className="text-sm text-ink-soft">{user.organisation}</div>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/organiser/staff" className="btn-ghost">{user?.role === "admin" ? "Gate staff and agents" : "Gate staff"}</Link>
          <Link href="/scan" className="btn-ghost">Scan</Link>
          <Link href="/organiser/events/new" className="btn-primary">New event</Link>
        </div>
      </div>

      {error && <div className="notice-bad">{error}</div>}
      {!events && !error && <Loader />}

      {events && events.length === 0 && (
        <div className="card p-10 text-center space-y-2">
          <div className="font-display font-medium text-xl">No events yet</div>
          <p className="text-sm text-ink-soft">Create your first event to start selling tickets. It appears on the home page as soon as it is saved.</p>
          <Link href="/organiser/events/new" className="btn-primary inline-flex mt-2">Create an event</Link>
        </div>
      )}

      {tools && (
        <div className="flex flex-wrap gap-3 items-end">
          <SearchField id="event-search" value={text} onChange={setText} placeholder="Title, artist or place" />
          <FilterField id="event-show" label="Show" value={show} onChange={setShow} options={SHOW} width="!w-52" />
        </div>
      )}

      {events && events.length > 0 && found.length === 0 && (
        <div className="card p-6 text-sm text-ink-soft">No event matches. <button type="button" className="link" onClick={() => { setText(""); setShow(""); }}>Show all events</button></div>
      )}

      {events && found.length > 0 && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {page.rows.map((event) => (
            <div key={event._id} className="flex flex-col gap-3 min-w-0">
              <EventCard event={event} href={managePath(event)} manage />
              <div className="flex flex-wrap gap-2">
                <Link href={managePath(event)} className="btn-secondary btn-sm">Dashboard</Link>
                <Link href={`${managePath(event)}/edit`} className="btn-ghost btn-sm">Edit</Link>
                {event.offSale ? (
                  <span className="chip-warn self-center">Off sale: organiser not active</span>
                ) : (
                  event.published !== false && <Link href={eventPath(event)} className="btn-ghost btn-sm">Public page</Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {events && found.length > 0 && <Pager {...page} onPage={page.setPage} />}
    </main>
  );
}
