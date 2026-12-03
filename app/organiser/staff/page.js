"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/app/lib/api";
import { getSession } from "@/app/lib/session";
import { isOver } from "@/app/lib/events";
import { eventTime } from "@/app/lib/format";
import Loader from "@/app/components/Loader";
import Pager from "@/app/components/Pager";
import { SearchField } from "@/app/components/ListTools";
import usePage from "@/app/hooks/usePage";

const EMPTY = { firstName: "", lastName: "", email: "", password: "", role: "staff", events: [], allEvents: false };
const NAME = { staff: "gate staff", agent: "agent" };
const CANNOT = { staff: "cannot admit tickets", agent: "cannot confirm payments" };

/** The events a person can be given: the ones still to come, plus any they already have. */
const choices = (events, chosen) => events.filter((e) => !isOver(e) || chosen.includes(e._id));

/** What "all events" means for this person: the organiser's own, or every event on the platform. */
const allLabel = (scope) => (scope === "own" ? "All my events, including new ones" : scope ? `All of ${scope}'s events, including new ones` : "All events, including new ones");

function EventChecklist({ events, chosen, onChange, legend, all, onAll, scope }) {
  const list = choices(events, chosen);
  const toggle = (id) => onChange(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  return (
    <fieldset className="space-y-2">
      <legend className="label">{legend}</legend>
      <label className="flex items-center gap-2 rounded-[var(--radius-control)] bg-brand-soft px-3 py-2 text-sm font-medium cursor-pointer">
        <input type="checkbox" className="accent-brand" checked={all} onChange={(e) => onAll(e.target.checked)} />
        {allLabel(scope)}
      </label>
      {!all && list.length === 0 && <p className="text-sm text-ink-soft">There are no upcoming events to assign.</p>}
      {!all && <div className="grid gap-1.5 p-px sm:grid-cols-2 max-h-64 overflow-y-auto">
        {list.map((e) => (
          <label key={e._id} className="flex items-start gap-2 rounded-[var(--radius-control)] px-3 py-2 text-sm ring-1 ring-line cursor-pointer">
            <input type="checkbox" className="mt-1 accent-brand" checked={chosen.includes(e._id)} onChange={() => toggle(e._id)} />
            <span className="min-w-0">
              <span className="block font-medium break-words">{e.title}</span>
              <span className="block text-xs text-ink-soft">{eventTime(e.date).format("ddd D MMM YYYY")}</span>
            </span>
          </label>
        ))}
      </div>}
    </fieldset>
  );
}

/** One gate account or agent: who they are, their events, and what can be done about them. */
function Member({ member, events, isAdmin, onChanged, onError }) {
  const [editing, setEditing] = useState(null); // { events, all } while being changed
  const [busy, setBusy] = useState(false);
  const assigned = member.events || [];
  // An organiser's own staff can only work that organiser's events.
  const open = member.organiser && isAdmin ? events.filter((e) => e.owner === member.organiser) : events;
  const scope = !member.organiser ? undefined : isAdmin ? member.organiserName : "own";
  const titles = events.filter((e) => assigned.includes(e._id));
  const active = member.status !== "deactivated";

  async function run(request) {
    setBusy(true);
    try {
      await request();
      setEditing(null);
      await onChanged();
    } catch (err) {
      onError(`${err.message || err}`);
    } finally {
      setBusy(false);
    }
  }

  const remove = () =>
    window.confirm(`Remove ${member.firstName} (${member.email})? They will no longer be able to log in.`) &&
    run(() => api.delete(`/users/staff/${member._id}`));
  const setStatus = (status) =>
    window.confirm(status === "active" ? `Activate ${member.firstName}? They will be able to log in.` : `Deactivate ${member.firstName}? They are signed out and cannot log in.`) &&
    run(() => api.put(`/admin/users/${member._id}/status`, { status }));

  return (
    <article aria-label={member.email} className="px-4 py-4 text-sm space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-medium">
            {member.firstName} {member.lastName}
            {!active && <span className="chip-bad ml-2">Deactivated</span>}
          </div>
          <div className="text-ink-soft break-all">{member.email}</div>
          {member.organiserName && <div className="text-xs text-ink-soft">Works for {member.organiserName}</div>}
        </div>
        <div className="flex flex-wrap gap-2">
          {editing === null && <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => setEditing({ events: assigned.filter((id) => open.some((e) => e._id === id)), all: Boolean(member.allEvents) })}>Choose events</button>}
          {isAdmin && <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => setStatus(active ? "deactivated" : "active")}>{active ? "Deactivate" : "Activate"}</button>}
          <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={remove}>Remove</button>
        </div>
      </div>
      {editing === null ? (
        member.allEvents ? (
          <div className="flex flex-wrap gap-1.5"><span className="chip-ok">{allLabel(scope).replace("All my events", "All their events")}</span></div>
        ) : titles.length ? (
          <div className="flex flex-wrap gap-1.5">
            {titles.map((e) => <span key={e._id} className={isOver(e) ? "chip-muted" : "chip-ok"}>{e.title}{isOver(e) ? " (ended)" : ""}</span>)}
          </div>
        ) : (
          <p className="notice-warn">No events yet: {CANNOT[member.role]}.</p>
        )
      ) : (
        <div className="space-y-3">
          <EventChecklist events={open} chosen={editing.events} onChange={(chosen) => setEditing({ ...editing, events: chosen })} all={editing.all} onAll={(all) => setEditing({ ...editing, all })} scope={scope} legend={`Events for ${member.firstName}`} />
          <div className="flex gap-2">
            <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => run(() => api.put(`/users/staff/${member._id}/events`, { events: editing.events, allEvents: editing.all }))}>Save events</button>
            <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </div>
      )}
    </article>
  );
}

const TOOLS_FROM = 7; // below this many people, the lists need no search

/** One list of people (gate staff or agents), ten to a page. */
function Group({ title, role, group, everyone, needle, ...rest }) {
  const page = usePage(group, 10, needle);
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="section-title">{title}</h2>
      {everyone === 0 ? (
        <div className="card p-6 text-sm text-ink-soft">{role === "agent" ? "No agents yet." : "No gate staff yet. Add the people who will work the gate."}</div>
      ) : group.length === 0 ? (
        <div className="card p-6 text-sm text-ink-soft">No one here matches.</div>
      ) : (
        <>
          <div className="card divide-y divide-mist">
            {page.rows.map((m) => <Member key={m._id} member={m} {...rest} />)}
          </div>
          <Pager {...page} onPage={page.setPage} />
        </>
      )}
    </section>
  );
}

/** Gate staff for an organiser; gate staff and sales agents for the platform admin. Each works only on chosen events. */
export default function TeamPage() {
  const [user, setUser] = useState(null);
  const [members, setMembers] = useState(null);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [text, setText] = useState("");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const isAdmin = user?.role === "admin";

  function load() {
    return Promise.all([api.get("/users/staff"), api.get("/events/mine")])
      .then(([team, list]) => {
        setMembers(team);
        setEvents([...list].sort((a, b) => new Date(a.date) - new Date(b.date)));
      })
      .catch((err) => setError(`${err.message || err}`));
  }
  useEffect(() => {
    setUser(getSession()?.user || null);
    load();
  }, []);

  function add(e) {
    e.preventDefault();
    setError(null);
    if (!form.firstName || !form.email || form.password.length < 6) {
      setError("First name, email and a password of at least 6 characters are required.");
      return;
    }
    setSaving(true);
    api
      .post("/users/staff", { ...form, role: isAdmin ? form.role : "staff" })
      .then(() => {
        setForm({ ...EMPTY, role: form.role });
        return load();
      })
      .catch((err) => setError(`${err.message || err}`))
      .finally(() => setSaving(false));
  }

  const needle = text.trim().toLowerCase();
  const groups = isAdmin
    ? [["Gate staff", "staff"], ["Agents", "agent"]]
    : [["Your gate staff", "staff"]];

  return (
    <main className="page py-9 space-y-6">
      <div className="space-y-1">
        <h1 className="page-title">Team</h1>
        <p className="text-sm text-ink-soft">
          Gate staff admit tickets at <Link href="/scan" className="link">/scan</Link>.
          {isAdmin && " Agents confirm merchant code payments."} Each person works only on the events you choose for them.
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[26rem_1fr]">
        <form onSubmit={add} aria-label="Add a person" className="card p-5 grid gap-3 sm:grid-cols-2">
          {isAdmin && (
            <div className="sm:col-span-2">
              <label htmlFor="role" className="label">Account type</label>
              <select id="role" className="input" value={form.role} onChange={set("role")}>
                <option value="staff">Gate staff</option>
                <option value="agent">Agent</option>
              </select>
            </div>
          )}
          <div><label htmlFor="firstName" className="label">First name</label><input id="firstName" className="input" value={form.firstName} onChange={set("firstName")} /></div>
          <div><label htmlFor="lastName" className="label">Last name</label><input id="lastName" className="input" value={form.lastName} onChange={set("lastName")} /></div>
          <div><label htmlFor="email" className="label">Email (their username)</label><input id="email" type="email" className="input" value={form.email} onChange={set("email")} /></div>
          <div><label htmlFor="password" className="label">Password</label><input id="password" type="text" className="input" value={form.password} onChange={set("password")} autoComplete="off" /></div>
          <div className="sm:col-span-2">
            <EventChecklist events={events} chosen={form.events} onChange={(chosen) => setForm({ ...form, events: chosen })} all={form.allEvents} onAll={(all) => setForm({ ...form, allEvents: all })} scope={isAdmin ? undefined : "own"} legend="Events they work on" />
          </div>
          {error && <div role="alert" className="notice-bad sm:col-span-2">{error}</div>}
          <div className="sm:col-span-2">
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Adding..." : `Add ${NAME[isAdmin ? form.role : "staff"]}`}</button>
          </div>
        </form>

        <div className="min-w-0 space-y-6">
          {!members && !error && <Loader />}
          {members && members.length >= TOOLS_FROM && (
            <div className="flex flex-wrap gap-3 items-end">
              <SearchField id="team-search" value={text} onChange={setText} placeholder="Name or email" />
            </div>
          )}
          {members && groups.map(([title, role]) => {
            const all = members.filter((m) => m.role === role);
            const group = needle ? all.filter((m) => [m.firstName, m.lastName, m.email, m.organiserName].filter(Boolean).join(" ").toLowerCase().includes(needle)) : all;
            return <Group key={role} title={title} role={role} group={group} everyone={all.length} needle={needle} events={events} isAdmin={isAdmin} onChanged={load} onError={setError} />;
          })}
        </div>
      </div>
    </main>
  );
}
