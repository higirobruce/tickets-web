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

const EMPTY = { firstName: "", lastName: "", email: "", password: "", role: "staff", events: [], allEvents: false, pointOfSale: "", merchants: [] };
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

const merchantLabel = (m) => `${m.code} · ${m.name}`;

/** Where an agent works, and which merchant codes they confirm. One point of sale; any number of codes. */
function DeskFields({ id, desk, value, onChange }) {
  const { merchants, places } = desk;
  const toggle = (m) => onChange({ merchants: value.merchants.includes(m) ? value.merchants.filter((x) => x !== m) : [...value.merchants, m] });
  if (!merchants.length || !places.length) {
    return (
      <p className="notice-warn">
        An agent needs a point of sale and a merchant code. Add {!merchants.length && !places.length ? "them" : !places.length ? "a point of sale" : "a merchant"} on the <Link href="/admin/merchants" className="link">Merchants</Link> page first.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={`${id}-place`} className="label">Point of sale</label>
        <select id={`${id}-place`} className="input" value={value.pointOfSale} onChange={(e) => onChange({ pointOfSale: e.target.value })}>
          <option value="">Choose a point of sale</option>
          {places.map((p) => <option key={p._id} value={p._id}>{p.name} · {p.address}</option>)}
        </select>
      </div>
      <fieldset className="space-y-2">
        <legend className="label">Merchant codes they handle</legend>
        <div className="grid gap-1.5 p-px sm:grid-cols-2 max-h-64 overflow-y-auto">
          {merchants.map((m) => (
            <label key={m._id} className="flex items-start gap-2 rounded-[var(--radius-control)] px-3 py-2 text-sm ring-1 ring-line cursor-pointer">
              <input type="checkbox" className="mt-1 accent-brand" checked={value.merchants.includes(m._id)} onChange={() => toggle(m._id)} />
              <span className="min-w-0">
                <span className="block font-medium break-words">{m.code}</span>
                <span className="block text-xs text-ink-soft break-words">{m.name}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

/** One gate account or agent: who they are, their events, and what can be done about them. */
function Member({ member, events, desk, isAdmin, onChanged, onError }) {
  const [editing, setEditing] = useState(null); // { events, all } while being changed
  const [desking, setDesking] = useState(null); // { pointOfSale, merchants } while being changed
  const agent = member.role === "agent" && isAdmin;
  const place = desk.places.find((p) => p._id === member.pointOfSale);
  const codes = desk.merchants.filter((m) => member.merchants?.includes(m._id));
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
      setDesking(null);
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
          {agent && desking === null && <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => setDesking({ pointOfSale: place?._id || "", merchants: codes.map((m) => m._id) })}>Point of sale and codes</button>}
          {isAdmin && <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => setStatus(active ? "deactivated" : "active")}>{active ? "Deactivate" : "Activate"}</button>}
          <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={remove}>Remove</button>
        </div>
      </div>
      {agent && (desking === null ? (
        <div className="space-y-1.5">
          {place && <p className="text-ink-soft break-words">Works at <span className="font-medium text-ink">{place.name}</span>, {place.address}</p>}
          {codes.length > 0 && <div className="flex flex-wrap gap-1.5">{codes.map((m) => <span key={m._id} className="chip-muted !whitespace-normal break-words">{merchantLabel(m)}</span>)}</div>}
          {!codes.length ? <p className="notice-warn">No merchant code yet: cannot confirm payments.</p> : !place && <p className="notice-warn">No point of sale yet.</p>}
        </div>
      ) : (
        <div className="space-y-3">
          <DeskFields id={`desk-${member._id}`} desk={desk} value={desking} onChange={(change) => setDesking({ ...desking, ...change })} />
          <div className="flex gap-2">
            <button type="button" className="btn-primary btn-sm" disabled={busy || !desking.pointOfSale || !desking.merchants.length} onClick={() => run(() => api.put(`/users/staff/${member._id}/desk`, desking))}>Save point of sale and codes</button>
            <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => setDesking(null)}>Cancel</button>
          </div>
        </div>
      ))}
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
  const [desk, setDesk] = useState({ merchants: [], places: [] }); // what agents can be given
  const [error, setError] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [text, setText] = useState("");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const isAdmin = user?.role === "admin";

  function load() {
    // Only admins have agents, so only they are asked for what agents can be given.
    const admin = getSession()?.user?.role === "admin";
    const read = (path) => (admin ? api.get(path) : []);
    return Promise.all([api.get("/users/staff"), api.get("/events/mine"), read("/admin/merchants"), read("/admin/points-of-sale")])
      .then(([team, list, merchants, places]) => {
        setDesk({ merchants, places });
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
    if (isAdmin && form.role === "agent" && (!form.pointOfSale || !form.merchants.length)) {
      setError("Choose the agent's point of sale and at least one merchant code.");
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
          {isAdmin && " Agents confirm payments to their merchant codes."} Each person works only on the events you choose for them.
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
          {isAdmin && form.role === "agent" && (
            <div className="sm:col-span-2">
              <DeskFields id="new" desk={desk} value={form} onChange={(change) => setForm({ ...form, ...change })} />
            </div>
          )}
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
              <SearchField id="team-search" value={text} onChange={setText} placeholder={isAdmin ? "Name, email, point of sale or code" : "Name or email"} />
            </div>
          )}
          {members && groups.map(([title, role]) => {
            const all = members.filter((m) => m.role === role);
            const deskWords = (m) => [desk.places.find((p) => p._id === m.pointOfSale)?.name, ...desk.merchants.filter((x) => m.merchants?.includes(x._id)).map(merchantLabel)];
            const group = needle ? all.filter((m) => [m.firstName, m.lastName, m.email, m.organiserName, ...deskWords(m)].filter(Boolean).join(" ").toLowerCase().includes(needle)) : all;
            return <Group key={role} title={title} role={role} group={group} everyone={all.length} needle={needle} events={events} desk={desk} isAdmin={isAdmin} onChanged={load} onError={setError} />;
          })}
        </div>
      </div>
    </main>
  );
}
