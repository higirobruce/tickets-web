"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/app/lib/api";
import Loader from "./Loader";
import useUser from "../hooks/useUser";
import { may } from "../lib/rights";
import { useConfirm } from "./Confirm";
import { useT } from "../lib/i18n/client";

/**
 * Who can admit this event's tickets. People are added to or taken off this one event here; accounts
 * are made, and "all events" is set, on the Team page.
 */
export default function EventStaff({ event }) {
  const t = useT();
  const user = useUser();
  // Whoever manages gate staff chooses their passwords, so it takes the right to scan as well.
  const manages = may(user, "team.manage") && may(user, "scan");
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
    if (!add && (await ask({ title: t("Take {name} off this event?", { name }), text: t("They can no longer admit its tickets. You can add them again."), action: t("Take off event"), back: t("Keep them on"), danger: true })) === null) return;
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
    <section aria-label={t("Gate staff")} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">{t("Gate staff for this event")}</h2>
        {manages && <Link href="/organiser/staff" className="btn-ghost btn-sm">{t("Add a person on Team")}</Link>}
      </div>
      {error && <div role="alert" className="notice-bad">{error}</div>}
      {!team && !error && <Loader />}
      {team && staff.length === 0 && <div className="card p-6 text-sm text-ink-soft">{t("No gate staff yet. Add the people who will work the gate on the Team page.")}</div>}
      {staff.length > 0 && (
        <ul className="card divide-y divide-hair">
          {[...staff].sort((a, b) => Number(here(b)) - Number(here(a))).map((m) => (
            <li key={m._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm">
              <div className="min-w-0">
                <div className="font-medium">
                  {m.firstName} {m.lastName}
                  {m.status === "deactivated" && <span className="chip-bad ml-2">{t("Deactivated")}</span>}
                </div>
                <div className="text-ink-soft break-all">{m.email}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className={here(m) ? "chip-ok" : "chip-muted"}>{m.allEvents ? t("All events") : here(m) ? t("On this event") : t("Not on this event")}</span>
                {manages && !m.allEvents && (
                  <button type="button" className={here(m) ? "btn-ghost btn-sm" : "btn-primary btn-sm"} disabled={busy === m._id} aria-label={here(m) ? t("Take off {email}", { email: m.email }) : t("Add {email}", { email: m.email })} onClick={() => change(m, !here(m))}>
                    {here(m) ? t("Take off") : t("Add")}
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
