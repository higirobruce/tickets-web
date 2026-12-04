"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/app/lib/api";
import { getSession } from "@/app/lib/session";
import Loader from "@/app/components/Loader";
import Message from "@/app/components/Message";
import Tile from "@/app/components/Tile";
import Pager from "@/app/components/Pager";
import RowList from "@/app/components/RowList";
import OrganiserPanel from "@/app/components/OrganiserPanel";
import { useConfirm } from "@/app/components/Confirm";
import { FilterField, SearchField } from "@/app/components/ListTools";
import usePage from "@/app/hooks/usePage";
import { eventTime, formatDateTime } from "@/app/lib/format";
import { eventPath, managePath, saleState } from "@/app/lib/events";
import { nameOf, revenueText, STATUS, statusOf } from "@/app/lib/organisers";

const SHOW_STATUS = [["", "All organisers"], ["pending", "Waiting for approval"], ["active", "Active"], ["deactivated", "Deactivated"]];
const TOOLS_FROM = 8; // below this many organisers, the list needs no search
const RECENT = 5; // the rest are on the Events page

const joined = (o) => eventTime(o.createdAt).format("D MMM YYYY");
const contact = (o) => [o.firstName, o.lastName].filter(Boolean).join(" ");

/** People who signed up and cannot log in until someone says yes: first on the page, one button each. */
function Approvals({ organisers, onApprove, onOpen }) {
  const waiting = organisers.filter((o) => statusOf(o) === "pending");
  if (!waiting.length) return null;
  return (
    <section aria-label="Waiting for approval" className="card overflow-hidden !ring-warn/30">
      <h2 className="bg-warn-soft px-4 py-3 text-sm font-semibold text-warn sm:px-5">Waiting for approval ({waiting.length})</h2>
      <ul className="divide-y divide-hair">
        {waiting.map((o) => (
          <li key={o._id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-sm sm:px-5">
            <div className="min-w-0">
              <div className="font-semibold break-words">{nameOf(o)}</div>
              <div className="text-xs text-muted break-words">{[contact(o), o.email, `signed up ${joined(o)}`].filter(Boolean).join(" · ")}</div>
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn-ghost btn-sm" aria-label={`Details of ${o.email}`} onClick={() => onOpen(o)}>Details</button>
              <button type="button" className="btn-primary btn-sm" aria-label={`Approve ${o.email}`} onClick={() => onApprove(o)}>Approve</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

const number = (value) => <span className="tabular-nums">{value}</span>;
const COLUMNS = [
  { head: "Status", cell: (o) => <span className={STATUS[statusOf(o)].chip}>{STATUS[statusOf(o)].label}</span> },
  { head: "Events", cell: (o) => number(o.events) },
  { head: "Paid tickets", cell: (o) => <>{number(o.paid ?? 0)}{o.complimentary > 0 && <div className="text-xs text-muted">+{o.complimentary} free</div>}</> },
  { head: "Revenue", cell: (o) => number(revenueText(o.revenue)) },
  { head: "Joined", cell: (o) => <span className="text-ink-soft">{joined(o)}</span> },
];

/** The organisers: search and filter once there are enough to need them, ten to a page, each opening on a click. */
function Organisers({ organisers, onOpen }) {
  const [text, setText] = useState("");
  const [show, setShow] = useState("");
  const needle = text.trim().toLowerCase();
  const found = useMemo(
    () => organisers.filter((o) =>
      (!show || statusOf(o) === show) &&
      (!needle || [o.organisation, o.firstName, o.lastName, o.email].filter(Boolean).join(" ").toLowerCase().includes(needle))),
    [organisers, needle, show]
  );
  const page = usePage(found, 10, `${needle}|${show}`);
  return (
    <section aria-label="Organisers" className="space-y-3">
      <h2 className="section-title">Organisers</h2>
      {organisers.length >= TOOLS_FROM && (
        <div className="flex flex-wrap gap-3 items-end">
          <SearchField id="organiser-search" value={text} onChange={setText} placeholder="Organisation, name or email" />
          <FilterField id="organiser-show" label="Show" value={show} onChange={setShow} options={SHOW_STATUS} width="!w-52" />
        </div>
      )}
      {organisers.length === 0 ? (
        <div className="card p-6 text-sm text-ink-soft">No organisers have signed up yet.</div>
      ) : found.length === 0 ? (
        <div className="card p-6 text-sm text-ink-soft">No organiser matches. <button type="button" className="link cursor-pointer" onClick={() => { setText(""); setShow(""); }}>Show all</button></div>
      ) : (
        <RowList
          rows={page.rows}
          nameOf={(o) => o.email}
          openLabel={(o) => `Manage ${nameOf(o)}`}
          onOpen={onOpen}
          grid="lg:grid-cols-[minmax(0,2fr)_7rem_4rem_6rem_minmax(0,1fr)_6.5rem_1.5rem]"
          lead={{
            head: "Organisation",
            title: nameOf,
            under: (o) => (
              <>
                <div className="truncate text-xs text-muted">{contact(o)}</div>
                <div className="truncate text-xs text-muted" title={o.email}>{o.email}</div>
              </>
            ),
          }}
          columns={COLUMNS}
        />
      )}
      <Pager {...page} onPage={page.setPage} />
    </section>
  );
}

/** Platform-wide view for admins: every organiser, their sales, and recent events. */
export default function Platform() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [user, setUser] = useState(null);
  const [onSale, setOnSale] = useState(null);
  const [openId, setOpenId] = useState(null); // the organiser whose panel is open
  const [notice, setNotice] = useState(null);
  const [ask, asking] = useConfirm();

  function load() {
    const overview = api.get("/admin/overview").then(setData).catch((err) => setError(`${err.message || err}`));
    // What the public can buy from right now; the rest of the page does not depend on it.
    api.get("/events", { auth: false })
      .then((events) => setOnSale(events.filter((e) => saleState(e) === "on-sale").length))
      .catch(() => setOnSale(null));
    return overview;
  }
  useEffect(() => {
    setUser(getSession()?.user || null);
    load();
  }, []);

  async function setStatus(account, status) {
    await api.put(`/admin/users/${account._id}/status`, { status });
    await load();
    setNotice(`${nameOf(account)} is ${status === "active" ? "active" : "deactivated"}.`);
  }

  async function approve(account) {
    setNotice(null);
    if ((await ask({ title: `Activate ${nameOf(account)}?`, text: "They will be able to log in.", action: "Activate account" })) === null) return;
    try {
      await setStatus(account, "active");
    } catch (err) {
      setError(`${err.message || err}`);
    }
  }

  const open = (account) => { setNotice(null); setOpenId(account._id); };

  if (user && user.role !== "admin") {
    return (
      <Message title="Admins only" text="This page is for platform admins.">
        <Link href="/organiser" className="btn-primary">Events</Link>
      </Message>
    );
  }
  if (error) return <main className="page py-10"><div className="notice-bad max-w-md">{error}</div></main>;
  if (!data) return <main className="page py-10"><Loader /></main>;

  const { totals, organisers, recentEvents } = data;
  const opened = organisers.find((o) => o._id === openId);
  return (
    <main className="page py-9 space-y-6">
      <h1 className="page-title">Overview</h1>
      {notice && <div role="status" className="notice-ok">{notice}</div>}
      <Approvals organisers={organisers} onApprove={approve} onOpen={open} />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Tile label="Organisers" value={totals.organisers} />
        <Tile label="Waiting for approval" value={totals.pending ?? 0} />
        <Tile label="Events" value={totals.events} />
        <Tile label="On sale now" value={onSale ?? "—"} />
        <Tile label="Paid tickets" value={totals.paid.toLocaleString()} />
        <Tile label="Complimentary tickets" value={(totals.complimentary ?? 0).toLocaleString()} />
        {(totals.revenue || []).length === 0 ? (
          <Tile label="Revenue" value="0" />
        ) : (
          totals.revenue.map((r) => (
            <Tile key={r.currency} className="col-span-2 sm:col-span-1" label={`Revenue (${r.currency})`} value={(r.amount ?? 0).toLocaleString()} />
          ))
        )}
        <Tile className="col-span-2 sm:col-span-1" label="Checked in" value={totals.consumed.toLocaleString()} />
      </div>

      <Organisers organisers={organisers} onOpen={open} />
      {opened && (
        <OrganiserPanel
          key={opened._id}
          account={opened}
          onClose={() => setOpenId(null)}
          onStatus={setStatus}
          onSaved={async (message) => { await load(); setOpenId(null); setNotice(message); }}
        />
      )}
      {asking}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="section-title">Recent events</h2>
          <Link href="/organiser" className="link text-sm">All events</Link>
        </div>
        <div className="card divide-y divide-mist">
          {recentEvents.slice(0, RECENT).map((e) => (
            <div key={e._id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div>
                <Link href={managePath(e)} className="font-medium hover:text-brand">{e.title}</Link>
                <div className="text-ink-soft">{formatDateTime(e.date)} · {e.location} · {e.owner?.organisation || e.owner?.email || "no owner"}</div>
              </div>
              <div className="flex items-center gap-2">
                {e.published === false && <span className="chip-warn">Draft</span>}
                {statusOf(e.owner) !== "active" ? (
                  <span className="chip-warn">Off sale: organiser not active</span>
                ) : (
                  e.published !== false && <Link href={eventPath(e)} className="btn-ghost btn-sm">Public page</Link>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
