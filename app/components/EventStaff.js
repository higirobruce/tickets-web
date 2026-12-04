"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/app/lib/api";
import Loader from "./Loader";
import { useConfirm } from "./Confirm";

/**
 * Who can admit this event's tickets. People are added to or taken off this one event here; accounts
 * are made, and "all events" is set, on the Team page.
 */
export default function EventStaff({ event }) {
  const [team, setTeam] = useState(null);
  const [events, setEvents] = useState([]);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [ask, asking] = useConfirm();

  const load = () =>
    Promise.all([api.get("/users/staff"), api.get("/events/mine")])
      .then(([members, mine]) => {
        setTeam(members);
        setEvents(mine);
      })
      .catch((err) => setError(`${err.message || err}`));
  useEffect(() => { load(); }, [event._id]);

  // The platform's own staff can work any event; an organiser's staff only that organiser's.
  const staff = (team || []).filter((m) => m.role === "staff" && (!m.organiser || m.organiser === event.owner));
  const here = (m) => m.allEvents || (m.events || []).includes(event._id);

  async function change(member, add) {
    const name = [member.firstName, member.lastName].filter(Boolean).join(" ") || member.email;
    if (!add && (await ask({ title: `Take ${name} off this event?`, text: "They can no longer admit its tickets. You can add them again.", action: "Take off event", back: "Keep them on", danger: true })) === null) return;
    setBusy(member._id);
    setError(null);
    // Events since deleted are dropped, or the server would refuse the list.
    const kept = (member.events || []).filter((id) => id !== event._id && events.some((e) => e._id === id));
    try {
      await api.put(`/users/staff/${member._id}/events`, { events: add ? [...kept, event._id] : kept });
      await load();
    } catch (err) {
      setError(`${err.message || err}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-label="Gate staff" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">Gate staff for this event</h2>
        <Link href="/organiser/staff" className="btn-ghost btn-sm">Add a person on Team</Link>
      </div>
      {error && <div role="alert" className="notice-bad">{error}</div>}
      {!team && !error && <Loader />}
      {team && staff.length === 0 && <div className="card p-6 text-sm text-ink-soft">No gate staff yet. Add the people who will work the gate on the Team page.</div>}
      {staff.length > 0 && (
        <ul className="card divide-y divide-hair">
          {[...staff].sort((a, b) => Number(here(b)) - Number(here(a))).map((m) => (
            <li key={m._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm">
              <div className="min-w-0">
                <div className="font-medium">
                  {m.firstName} {m.lastName}
                  {m.status === "deactivated" && <span className="chip-bad ml-2">Deactivated</span>}
                </div>
                <div className="text-ink-soft break-all">{m.email}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className={here(m) ? "chip-ok" : "chip-muted"}>{m.allEvents ? "All events" : here(m) ? "On this event" : "Not on this event"}</span>
                {!m.allEvents && (
                  <button type="button" className={here(m) ? "btn-ghost btn-sm" : "btn-primary btn-sm"} disabled={busy === m._id} aria-label={`${here(m) ? "Take off" : "Add"} ${m.email}`} onClick={() => change(m, !here(m))}>
                    {here(m) ? "Take off" : "Add"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {asking}
    </section>
  );
}
