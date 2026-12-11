"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { MagnifyingGlassIcon, PlusIcon } from "@heroicons/react/24/outline";
import { api } from "@/app/lib/api";
import { getSession } from "@/app/lib/session";
import Loader from "@/app/components/Loader";
import Pager from "@/app/components/Pager";
import PeopleList from "@/app/components/team/PeopleList";
import PersonPanel from "@/app/components/team/PersonPanel";
import AddPerson from "@/app/components/team/AddPerson";
import PlatformUsers from "@/app/components/team/PlatformUsers";
import { can, isFullAdmin, isPlatform, may } from "@/app/lib/rights";
import { merchantLabel } from "@/app/components/team/access";
import usePage from "@/app/hooks/usePage";
import { msg } from "@/app/lib/i18n/core";
import { useT } from "@/app/lib/i18n/client";

const TABS = [["staff", msg("Gate staff")], ["agent", msg("Agents")], ["platform", msg("Platform users")], ["users", msg("Users")]];
const TOOLS_FROM = 7; // below this many people, the list needs no search

/**
 * Gate staff for an organiser; gate staff and sales agents for the platform, each working only on chosen
 * events. Full admins also keep the platform's own users here, and an organiser their own users.
 */
export default function TeamPage() {
  const t = useT();
  const [user, setUser] = useState(null);
  const [members, setMembers] = useState(null);
  const [events, setEvents] = useState([]);
  const [desk, setDesk] = useState({ merchants: [], places: [] }); // what agents can be given
  const [organisers, setOrganisers] = useState([]); // for the platform: who an agent can be linked to
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [tab, setTab] = useState("staff");
  const [text, setText] = useState("");
  const [orgFilter, setOrgFilter] = useState(""); // agents, for the platform: "", "none" or an organiser's id
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [platform, setPlatform] = useState([]); // platform users, for full admins
  const [mine, setMine] = useState([]); // an organiser's own users
  const isAdmin = isPlatform(user); // the whole platform's team, not one organiser's
  const full = isFullAdmin(user);
  const organiser = user?.role === "organiser";
  // Adding or changing an account sets its password, so a platform user also needs the right to what it does.
  // An organiser's own people add agents with the right to the organiser's points of sale and merchants.
  const manages = (kind) =>
    user?.role === "member" ? may(user, "team.manage") && may(user, kind === "agent" ? "merchants.manage" : "scan")
    : user?.role !== "platform" || (can(user, "team.manage") && can(user, kind === "agent" ? "desk" : "scan"));
  const kinds = ["staff", "agent"].filter(manages);
  // Agents are the organiser's too: seen by an organiser, and by their people who may see the sales points.
  const sellsOwn = organiser || (user?.role === "member" && may(user, "merchants.view"));

  function load() {
    // Agents are given the platform's merchants and points of sale, or an organiser's own.
    const viewer = getSession()?.user;
    const read = (path, allowed) => (allowed ? api.get(path) : []);
    const admin = isPlatform(viewer);
    const own = viewer?.role === "organiser" || (viewer?.role === "member" && may(viewer, "merchants.view"));
    const base = admin ? "/admin" : "/organiser";
    return Promise.all([api.get("/users/staff"), api.get("/events/mine"), read(`${base}/merchants`, admin || own), read(`${base}/points-of-sale`, admin || own), read("/admin/platform-users", isFullAdmin(viewer)), read("/organiser/users", viewer?.role === "organiser")])
      .then(([team, list, merchants, places, platformUsers, users]) => {
        setPlatform(platformUsers);
        setMine(users);
        setDesk({ merchants, places, href: admin ? "/admin/merchants" : "/organiser/selling" });
        setMembers(team);
        setEvents([...list].sort((a, b) => new Date(a.date) - new Date(b.date)));
        setError(null);
      })
      .catch((err) => setError(`${err.message || err}`));
  }
  useEffect(() => {
    setUser(getSession()?.user || null);
    load();
  }, []);

  useEffect(() => {
    if (isAdmin) api.get("/admin/sales-organisers").then(setOrganisers).catch(() => setOrganisers([]));
  }, [isAdmin]);

  const tabs = TABS.filter(([id]) => (id === "platform" ? full : id === "users" ? organiser : id === "agent" ? isAdmin || sellsOwn : true));
  const role = tabs.some(([id]) => id === tab) ? tab : "staff";
  const own = role === "platform" || role === "users";
  const scope = role === "users" ? "member" : "platform";
  const everyone = (members || []).filter((m) => m.role === role);
  // The platform's agents are each for one organiser, or still for none.
  const byOrganiser = isAdmin && role === "agent";
  const unlinked = byOrganiser ? everyone.filter((m) => !m.organiser).length : 0;
  const organisersOf = byOrganiser ? [...new Map(everyone.filter((m) => m.organiser).map((m) => [m.organiser, m.organiserName || "—"]))] : [];
  const all = byOrganiser && orgFilter ? everyone.filter((m) => (orgFilter === "none" ? !m.organiser : m.organiser === orgFilter)) : everyone;
  const needle = text.trim().toLowerCase();
  const words = (m) => [m.firstName, m.lastName, m.email, m.organiserName, desk.places.find((p) => p._id === m.pointOfSale)?.name, ...desk.merchants.filter((x) => m.merchants?.includes(x._id)).map(merchantLabel)];
  const found = needle ? all.filter((m) => words(m).filter(Boolean).join(" ").toLowerCase().includes(needle)) : all;
  const page = usePage(found, 10, `${role}|${needle}|${orgFilter}`);
  const opened = members?.find((m) => m._id === openId);
  const choose = (id) => { setTab(id); setText(""); setNotice(null); };
  const addButton = (own || manages(role)) && (
    <button type="button" className="btn-primary" disabled={!members} onClick={() => { setNotice(null); setAdding(true); }}>
      <PlusIcon aria-hidden="true" className="size-4" />
      {role === "users" ? t("Add user") : own ? t("Add platform user") : t("Add team")}
    </button>
  );
  const count = (id) => (id === "platform" ? platform.length : id === "users" ? mine.length : members.filter((m) => m.role === id).length);
  const linked = (allowed, href, text) => (allowed ? <Link href={href} className="link">{text}</Link> : text);

  return (
    <main className="page py-9 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="page-title">{t("Team")}</h1>
          <p className="text-sm text-ink-soft">
            {role === "users" ? (
              t("People who help you run your events, each with their own login. Each can see and do only what you choose.")
            ) : own ? (
              t("People who work for the platform. Each can see and do only what you choose.")
            ) : role === "agent" ? (
              isAdmin
                ? t("Agents confirm payments to their merchant codes. Manage codes and points of sale on {page}.", { page: linked(can(user, "merchants.view"), "/admin/merchants", t("Merchants")) })
                : t("Agents sell your tickets and confirm payments to your merchant codes. Manage your codes and points of sale on {page}.", { page: linked(true, "/organiser/selling", t("Selling")) })
            ) : (
              t("Gate staff admit tickets at {page}, only on the events you choose for them.", { page: linked(!isAdmin || can(user, "scan"), "/scan", "/scan") })
            )}
          </p>
        </div>
        {addButton}
      </div>

      {(isAdmin || sellsOwn) && (
        <div role="tablist" aria-label={t("Team")} className="tabs">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={role === id} className="tab" onClick={() => choose(id)}>
              {t(label)}
              {members && <span className="ml-2 rounded-full bg-mist px-2 py-0.5 text-xs tabular-nums text-ink-soft">{count(id)}</span>}
            </button>
          ))}
        </div>
      )}

      {notice && <div role="status" className="notice-ok">{notice}</div>}
      {error && <div role="alert" className="notice-bad">{error} <button type="button" className="link cursor-pointer" onClick={load}>{t("Try again")}</button></div>}
      {!members && !error && <Loader />}

      {members && own && (
        <section aria-label={role === "users" ? t("Users") : t("Platform users")} className="space-y-3">
          <PlatformUsers scope={scope} people={role === "users" ? mine : platform} adding={adding} onAdd={() => { setNotice(null); setAdding(true); }} onCloseAdd={() => setAdding(false)} onChanged={load} onNotice={setNotice} />
        </section>
      )}

      {members && !own && (
        <section aria-label={t(TABS.find(([id]) => id === role)[1])} className="space-y-3">
          {byOrganiser && unlinked > 0 && (
            <div role="status" className="notice-warn flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 basis-72">{t.n(unlinked, "{count} agent is not linked to an organiser yet. They can sell events of any organiser.", "{count} agents are not linked to an organiser yet. They can sell events of any organiser.")}</p>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setOrgFilter(orgFilter === "none" ? "" : "none")}>{orgFilter === "none" ? t("Show all") : t("Show only these")}</button>
            </div>
          )}
          {byOrganiser && organisersOf.length > 0 && (
            <div className="flex max-w-xs flex-col">
              <label htmlFor="agent-organiser" className="label">{t("Organiser")}</label>
              <select id="agent-organiser" className="input" value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)}>
                <option value="">{t("All organisers")}</option>
                {unlinked > 0 && <option value="none">{t("Needs an organiser")}</option>}
                {organisersOf.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </div>
          )}
          {all.length >= TOOLS_FROM && (
            <div className="relative max-w-md">
              <MagnifyingGlassIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input type="search" className="input !pl-9" aria-label={t("Search")} autoComplete="off" placeholder={role === "agent" ? t("Search name, email, point of sale or code") : t("Search name or email")} value={text} onChange={(e) => setText(e.target.value)} />
            </div>
          )}
          {everyone.length === 0 ? (
            <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
              <div className="font-semibold">{role === "agent" ? t("No agents yet") : t("No gate staff yet")}</div>
              <p className="max-w-sm text-sm text-ink-soft">{role === "agent" ? t("Add the people who confirm merchant code payments.") : t("Add the people who will work the gate.")}</p>
              {addButton}
            </div>
          ) : found.length === 0 ? (
            <div className="card p-6 text-sm text-ink-soft">{t("No one here matches.")} <button type="button" className="link cursor-pointer" onClick={() => setText("")}>{t("Show everyone")}</button></div>
          ) : (
            <>
              <PeopleList role={role} people={page.rows} events={events} desk={desk} isAdmin={isAdmin} onOpen={manages(role) ? (m) => { setNotice(null); setOpenId(m._id); } : undefined} />
              <Pager {...page} onPage={page.setPage} />
            </>
          )}
        </section>
      )}

      {adding && !own && (
        <AddPerson role={role} kinds={kinds} isAdmin={isAdmin} events={events} desk={desk} onClose={() => setAdding(false)} onAdded={async (added) => { setTab(added); setText(""); await load(); }} />
      )}
      {opened && (
        <PersonPanel
          key={opened._id}
          member={opened}
          events={events}
          desk={desk}
          organisers={organisers}
          isAdmin={isAdmin}
          onClose={() => setOpenId(null)}
          onSaved={async (message, close) => { await load(); setNotice(message); if (close) setOpenId(null); }}
          onRemoved={async (message) => { setOpenId(null); setNotice(message); await load(); }}
        />
      )}
    </main>
  );
}
