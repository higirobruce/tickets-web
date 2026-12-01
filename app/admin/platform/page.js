"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/app/lib/api";
import { getSession } from "@/app/lib/session";
import Loader from "@/app/components/Loader";
import Message from "@/app/components/Message";
import { eventTime, formatDateTime } from "@/app/lib/format";
import { eventPath, managePath, saleState } from "@/app/lib/events";

function Tile({ label, value }) {
  return (
    <div className="card p-5 flex flex-col">
      <div className="text-sm text-ink-soft">{label}</div>
      <div className="font-display font-semibold text-2xl lg:text-3xl tabular-nums break-words">{value}</div>
    </div>
  );
}

const revenueText = (revenue) =>
  revenue?.length ? revenue.map((r) => `${(r.amount ?? 0).toLocaleString()} ${r.currency}`).join(" · ") : "—";

const ROLES = ["admin", "organiser", "staff"];

/** Platform-wide view for admins: every organiser, their sales, and recent events. */
export default function Platform() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [user, setUser] = useState(null);
  const [onSale, setOnSale] = useState(null);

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

  async function setRole(account, role) {
    if (!window.confirm(`Change ${account.email} from ${account.role} to ${role}?`)) return;
    try {
      await api.put(`/admin/users/${account._id}`, { role });
      load();
    } catch (err) {
      setError(`${err.message || err}`);
    }
  }

  if (user && user.role !== "admin") {
    return (
      <Message title="Admins only" text="This page is for platform admins.">
        <Link href="/organiser" className="btn-primary">My events</Link>
      </Message>
    );
  }
  if (error) return <main className="page py-10"><div className="notice-bad max-w-md">{error}</div></main>;
  if (!data) return <main className="page py-10"><Loader /></main>;

  const { totals, organisers, recentEvents } = data;
  return (
    <main className="page py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="page-title">Platform overview</h1>
        <Link href="/organiser" className="btn-ghost btn-sm">All events</Link>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Tile label="Organisers" value={totals.organisers} />
        <Tile label="Events" value={totals.events} />
        <Tile label="On sale now" value={onSale ?? "—"} />
        <Tile label="Tickets" value={totals.tickets.toLocaleString()} />
        <Tile label="Paid" value={totals.paid.toLocaleString()} />
        {(totals.revenue || []).length === 0 ? (
          <Tile label="Revenue" value="0" />
        ) : (
          totals.revenue.map((r) => (
            <Tile key={r.currency} label={`Revenue (${r.currency})`} value={(r.amount ?? 0).toLocaleString()} />
          ))
        )}
        <Tile label="Checked in" value={totals.consumed.toLocaleString()} />
      </div>

      <section className="space-y-3">
        <h2 className="section-title">Organisers</h2>
        <div className="card overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr><th>Organisation</th><th>Contact</th><th className="num">Events</th><th className="num">Tickets</th><th className="num">Revenue</th><th>Joined</th><th>Role</th></tr>
            </thead>
            <tbody>
              {organisers.map((o) => (
                <tr key={o._id}>
                  <td className="font-medium">{o.organisation || "—"}</td>
                  <td className="text-ink-soft">{o.firstName} {o.lastName}<br />{o.email}</td>
                  <td className="num">{o.events}</td>
                  <td className="num">{o.tickets}</td>
                  <td className="num">{revenueText(o.revenue)}</td>
                  <td className="nowrap text-ink-soft">{eventTime(o.createdAt).format("D MMM YYYY")}</td>
                  <td>
                    <select aria-label={`Role for ${o.email}`} className="input !w-32 py-1.5" value={o.role} onChange={(e) => setRole(o, e.target.value)}>
                      {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
              {organisers.length === 0 && <tr><td colSpan="7" className="!py-6 text-ink-soft">No organisers have signed up yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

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
                {e.published !== false && <Link href={eventPath(e)} className="btn-ghost btn-sm">Public page</Link>}
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
