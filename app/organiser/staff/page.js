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
import { merchantLabel } from "@/app/components/team/access";
import usePage from "@/app/hooks/usePage";
import { msg } from "@/app/lib/i18n/core";
import { useT } from "@/app/lib/i18n/client";

const TABS = [["staff", msg("Gate staff")], ["agent", msg("Agents")]];
const TOOLS_FROM = 7; // below this many people, the list needs no search

/** Gate staff for an organiser; gate staff and sales agents for the platform admin. Each works only on chosen events. */
export default function TeamPage() {
  const t = useT();
  const [user, setUser] = useState(null);
  const [members, setMembers] = useState(null);
  const [events, setEvents] = useState([]);
  const [desk, setDesk] = useState({ merchants: [], places: [] }); // what agents can be given
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [tab, setTab] = useState("staff");
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState(null);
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
        setError(null);
      })
      .catch((err) => setError(`${err.message || err}`));
  }
  useEffect(() => {
    setUser(getSession()?.user || null);
    load();
  }, []);

  const role = isAdmin ? tab : "staff";
  const all = (members || []).filter((m) => m.role === role);
  const needle = text.trim().toLowerCase();
  const words = (m) => [m.firstName, m.lastName, m.email, m.organiserName, desk.places.find((p) => p._id === m.pointOfSale)?.name, ...desk.merchants.filter((x) => m.merchants?.includes(x._id)).map(merchantLabel)];
  const found = needle ? all.filter((m) => words(m).filter(Boolean).join(" ").toLowerCase().includes(needle)) : all;
  const page = usePage(found, 10, `${role}|${needle}`);
  const opened = members?.find((m) => m._id === openId);
  const choose = (id) => { setTab(id); setText(""); setNotice(null); };
  const addButton = (
    <button type="button" className="btn-primary" disabled={!members} onClick={() => { setNotice(null); setAdding(true); }}>
      <PlusIcon aria-hidden="true" className="size-4" />
      {t("Add team")}
    </button>
  );

  return (
    <main className="page py-9 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="page-title">{t("Team")}</h1>
          <p className="text-sm text-ink-soft">
            {role === "agent" ? (
              t("Agents confirm payments to their merchant codes. Manage codes and points of sale on {page}.", { page: <Link href="/admin/merchants" className="link">{t("Merchants")}</Link> })
            ) : (
              t("Gate staff admit tickets at {page}, only on the events you choose for them.", { page: <Link href="/scan" className="link">/scan</Link> })
            )}
          </p>
        </div>
        {addButton}
      </div>

      {isAdmin && (
        <div role="tablist" aria-label={t("Team")} className="tabs">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className="tab" onClick={() => choose(id)}>
              {t(label)}
              {members && <span className="ml-2 rounded-full bg-mist px-2 py-0.5 text-xs tabular-nums text-ink-soft">{members.filter((m) => m.role === id).length}</span>}
            </button>
          ))}
        </div>
      )}

      {notice && <div role="status" className="notice-ok">{notice}</div>}
      {error && <div role="alert" className="notice-bad">{error} <button type="button" className="link cursor-pointer" onClick={load}>{t("Try again")}</button></div>}
      {!members && !error && <Loader />}

      {members && (
        <section aria-label={t(TABS.find(([id]) => id === role)[1])} className="space-y-3">
          {all.length >= TOOLS_FROM && (
            <div className="relative max-w-md">
              <MagnifyingGlassIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input type="search" className="input !pl-9" aria-label={t("Search")} autoComplete="off" placeholder={role === "agent" ? t("Search name, email, point of sale or code") : t("Search name or email")} value={text} onChange={(e) => setText(e.target.value)} />
            </div>
          )}
          {all.length === 0 ? (
            <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
              <div className="font-semibold">{role === "agent" ? t("No agents yet") : t("No gate staff yet")}</div>
              <p className="max-w-sm text-sm text-ink-soft">{role === "agent" ? t("Add the people who confirm merchant code payments.") : t("Add the people who will work the gate.")}</p>
              {addButton}
            </div>
          ) : found.length === 0 ? (
            <div className="card p-6 text-sm text-ink-soft">{t("No one here matches.")} <button type="button" className="link cursor-pointer" onClick={() => setText("")}>{t("Show everyone")}</button></div>
          ) : (
            <>
              <PeopleList role={role} people={page.rows} events={events} desk={desk} isAdmin={isAdmin} onOpen={(m) => { setNotice(null); setOpenId(m._id); }} />
              <Pager {...page} onPage={page.setPage} />
            </>
          )}
        </section>
      )}

      {adding && (
        <AddPerson role={role} isAdmin={isAdmin} events={events} desk={desk} onClose={() => setAdding(false)} onAdded={async (added) => { setTab(added); setText(""); await load(); }} />
      )}
      {opened && (
        <PersonPanel
          key={opened._id}
          member={opened}
          events={events}
          desk={desk}
          isAdmin={isAdmin}
          onClose={() => setOpenId(null)}
          onSaved={async (message, close) => { await load(); setNotice(message); if (close) setOpenId(null); }}
          onRemoved={async (message) => { setOpenId(null); setNotice(message); await load(); }}
        />
      )}
    </main>
  );
}
