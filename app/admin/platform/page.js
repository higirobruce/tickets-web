"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/app/lib/api";
import { getSession } from "@/app/lib/session";
import Loader from "@/app/components/Loader";
import Message from "@/app/components/Message";
import Tile from "@/app/components/Tile";
import Pager from "@/app/components/Pager";
import EditOrganiser from "@/app/components/EditOrganiser";
import { FilterField, SearchField } from "@/app/components/ListTools";
import usePage from "@/app/hooks/usePage";
import { eventTime, formatDateTime } from "@/app/lib/format";
import { eventPath, managePath, saleState } from "@/app/lib/events";

const revenueText = (revenue) =>
  revenue?.length ? revenue.map((r) => `${(r.amount ?? 0).toLocaleString()} ${r.currency}`).join(" · ") : "—";

const STATUS = {
  pending: { label: "Pending", chip: "chip-warn" },
  active: { label: "Active", chip: "chip-ok" },
  deactivated: { label: "Deactivated", chip: "chip-bad" },
};
const statusOf = (account) => (STATUS[account?.status] ? account.status : "active");

/** What deactivating this organiser will do, said before it is done. */
function deactivationWarning(account, name) {
  const events = account.upcoming
    ? ` Their ${account.upcoming === 1 ? "upcoming event goes" : `${account.upcoming} upcoming events go`} off sale and off the public site. Tickets already sold stay valid, but only platform admins and platform gate staff can scan them.`
    : "";
  return `Deactivate ${name}? They and their gate staff will be signed out and cannot log in.${events}`;
}

const SHOW_STATUS = [["", "All organisers"], ["pending", "Waiting for approval"], ["active", "Active"], ["deactivated", "Deactivated"]];
const TOOLS_FROM = 8; // below this many organisers, the table needs no search

/** The organisers table: search and filter once there are enough to need them, ten to a page. */
function Organisers({ organisers, onStatus, onEdit }) {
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
  const tools = organisers.length >= TOOLS_FROM;
  return (
    <section aria-label="Organisers" className="space-y-3">
      <h2 className="section-title">Organisers</h2>
      {tools && (
        <div className="flex flex-wrap gap-3 items-end">
          <SearchField id="organiser-search" value={text} onChange={setText} placeholder="Organisation, name or email" />
          <FilterField id="organiser-show" label="Show" value={show} onChange={setShow} options={SHOW_STATUS} width="!w-52" />
        </div>
      )}
      <div className="card overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr><th>Organisation</th><th>Status</th><th>Contact</th><th className="num">Events</th><th className="num">Paid</th><th className="num">Free</th><th className="num">Revenue</th><th>Joined</th></tr>
          </thead>
          <tbody>
            {page.rows.map((o) => (
              <tr key={o._id}>
                <td className="font-medium">{o.organisation || "—"}</td>
                <td>
                  <div className="flex flex-col items-start gap-2">
                    <span className={STATUS[statusOf(o)].chip}>{STATUS[statusOf(o)].label}</span>
                    <div className="flex gap-2">
                      <button type="button" className="btn-ghost btn-sm" aria-label={`Edit ${o.email}`} onClick={() => onEdit(o)}>Edit</button>
                      {statusOf(o) !== "active" && (
                        <button type="button" className="btn-primary btn-sm" aria-label={`Activate ${o.email}`} onClick={() => onStatus(o, "active")}>Activate</button>
                      )}
                      {statusOf(o) !== "deactivated" && (
                        <button type="button" className="btn-ghost btn-sm" aria-label={`Deactivate ${o.email}`} onClick={() => onStatus(o, "deactivated")}>Deactivate</button>
                      )}
                    </div>
                  </div>
                </td>
                <td className="text-ink-soft">{o.firstName} {o.lastName}<br />{o.email}</td>
                <td className="num">{o.events}</td>
                <td className="num">{o.paid ?? 0}</td>
                <td className="num">{o.complimentary ?? 0}</td>
                <td className="num">{revenueText(o.revenue)}</td>
                <td className="nowrap text-ink-soft">{eventTime(o.createdAt).format("D MMM YYYY")}</td>
              </tr>
            ))}
            {organisers.length === 0 && <tr><td colSpan="8" className="!py-6 text-ink-soft">No organisers have signed up yet.</td></tr>}
            {organisers.length > 0 && found.length === 0 && (
              <tr><td colSpan="8" className="!py-6 text-ink-soft">No organiser matches. <button type="button" className="link" onClick={() => { setText(""); setShow(""); }}>Show all</button></td></tr>
            )}
          </tbody>
        </table>
      </div>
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
  const [editing, setEditing] = useState(null); // the organiser whose details are being corrected

  function load() {
    api.get("/admin/overview").then(setData).catch((err) => setError(`${err.message || err}`));
    // What the public can buy from right now; the rest of the page does not depend on it.
    api.get("/events", { auth: false })
      .then((events) => setOnSale(events.filter((e) => saleState(e) === "on-sale").length))
      .catch(() => setOnSale(null));
  }
  useEffect(() => {
    setUser(getSession()?.user || null);
    load();
  }, []);

  async function setStatus(account, status) {
    const name = account.organisation || account.email;
    const question = status === "active" ? `Activate ${name}? They will be able to log in.` : deactivationWarning(account, name);
    if (!window.confirm(question)) return;
    try {
      await api.put(`/admin/users/${account._id}/status`, { status });
      load();
    } catch (err) {
      setError(`${err.message || err}`);
    }
  }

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
  return (
    <main className="page py-9 space-y-6">
      <h1 className="page-title">Overview</h1>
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
            <Tile key={r.currency} label={`Revenue (${r.currency})`} value={(r.amount ?? 0).toLocaleString()} />
          ))
        )}
        <Tile label="Checked in" value={totals.consumed.toLocaleString()} />
      </div>

      <Organisers organisers={organisers} onStatus={setStatus} onEdit={setEditing} />
      {editing && <EditOrganiser account={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}

      <section className="space-y-3">
        <h2 className="section-title">Recent events</h2>
        <div className="card divide-y divide-mist">
          {recentEvents.map((e) => (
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
