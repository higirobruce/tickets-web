"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Pie, Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Legend,
} from "chart.js";
import Loader from "@/app/components/Loader";
import { api } from "@/app/lib/api";
import OrganiserTools from "@/app/components/OrganiserTools";
import Message from "@/app/components/Message";
import EventControls from "@/app/components/EventControls";
import { eventPath, managePath, ticketStatus } from "@/app/lib/events";
import { eventTime } from "@/app/lib/format";
import { ticketPath, ticketRef } from "@/app/lib/tickets";

ChartJS.register(ArcElement, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);
ChartJS.defaults.font.family = "Poppins, sans-serif";
ChartJS.defaults.color = "#4a4a6a";

const palette = {
  backgroundColor: [
    "rgba(123, 31, 162, 0.8)",
    "rgba(245, 166, 35, 0.8)",
    "rgba(18, 52, 116, 0.8)",
    "rgba(100, 97, 252, 0.8)",
    "rgba(186, 142, 214, 0.8)",
    "rgba(45, 10, 63, 0.8)",
  ],
  borderColor: [
    "rgba(123, 31, 162, 1)",
    "rgba(245, 166, 35, 1)",
    "rgba(18, 52, 116, 1)",
    "rgba(100, 97, 252, 1)",
    "rgba(186, 142, 214, 1)",
    "rgba(45, 10, 63, 1)",
  ],
  borderWidth: 1,
};

function Tile({ label, value, hint }) {
  return (
    <div className="card p-5 flex flex-col">
      <div className="text-sm text-ink-soft">{label}</div>
      <div className="font-display font-semibold text-2xl lg:text-3xl tabular-nums break-words">{value}</div>
      {hint && <div className="text-xs text-ink-soft">{hint}</div>}
    </div>
  );
}

const buyerPhone = (t) => t.payment?.phone ?? t.momoPayload?.payer?.partyId;
const paidAmount = (t) => t.payment?.amount ?? t.momoPayload?.amount;

export default function EventDashboard() {
  const { id } = useParams();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refreshedAt, setRefreshedAt] = useState(null);

  function load() {
    return api.get(`/events/${id}/dashboard`)
      .then((res) => {
        setData(res);
        setRefreshedAt(new Date());
        // An old bookmark with a database id moves to the event's own address.
        if (res.event.slug && res.event.slug !== id) router.replace(managePath(res.event));
      })
      .catch((err) => setError(`${err.message || err}`));
  }

  useEffect(() => {
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [id]);

  if (error) {
    return (
      <Message title="Dashboard unavailable" text={error}>
        <Link href="/organiser" className="btn-primary">My events</Link>
      </Message>
    );
  }
  if (!data) return <main className="page py-8"><Loader /></main>;

  const { event, totals, byPackage, recent } = data;
  const revenue = totals.revenue || [];
  const multiCurrency = new Set(byPackage.map((p) => p.currency)).size > 1;
  const labels = byPackage.map((p) => (multiCurrency ? `${p.title} (${p.currency})` : p.title));
  const capacityHint =
    totals.tickets > 0 ? `${Math.round((totals.consumed / totals.tickets) * 100)}% checked in` : null;

  return (
    <main className="page py-8 space-y-6">
      <div className="flex flex-row flex-wrap gap-3 items-start justify-between">
        <div>
          <Link href="/organiser" className="text-sm link">
            My events
          </Link>
          <h1 className="page-title">{event.title}</h1>
          <div className="text-sm text-ink-soft">
            {event.location} · {event.artist}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href={`/organiser/events/${id}/edit`} className="btn-secondary btn-sm">
            Edit
          </Link>
          {event.published !== false && !event.offSale && (
            <Link href={eventPath(event)} className="btn-ghost btn-sm">
              Public page
            </Link>
          )}
          <button type="button" onClick={load} className="btn-ghost btn-sm">
            Refresh
          </button>
        </div>
      </div>

      {event.offSale && (
        <div className="notice-warn">The organiser of this event is not active, so it is off sale and off the public site. Tickets already sold stay valid.</div>
      )}

      <EventControls event={event} onChanged={load} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Tile label="Tickets issued" value={totals.tickets.toLocaleString()} hint={`${totals.paid.toLocaleString()} paid online`} />
        {revenue.length === 0 ? (
          <Tile label="Revenue" value="0" />
        ) : (
          revenue.map((r) => (
            <Tile key={r.currency} label={`Revenue (${r.currency})`} value={(r.amount ?? 0).toLocaleString()} />
          ))
        )}
        <Tile label="Checked in" value={totals.consumed.toLocaleString()} hint={capacityHint} />
        <Tile label="Not yet used" value={totals.pending.toLocaleString()} />
      </div>

      {byPackage.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="card p-5 flex flex-col items-center space-y-3">
            <h2 className="text-sm font-medium">Revenue by package</h2>
            <div className="w-full max-w-72"><Pie data={{ labels, datasets: [{ label: "Revenue", data: byPackage.map((p) => p.revenue), ...palette }] }} /></div>
          </div>
          <div className="card p-5 flex flex-col items-center space-y-3">
            <h2 className="text-sm font-medium">Tickets by package</h2>
            <Bar data={{ labels, datasets: [{ label: "Tickets", data: byPackage.map((p) => p.count), ...palette }] }} />
          </div>
          <div className="card p-5 overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Package</th>
                  <th className="num">Sold</th>
                  <th className="num">In</th>
                  <th className="num">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {byPackage.map((p) => (
                  <tr key={`${p.title}-${p.currency}`}>
                    <td>{p.title}</td>
                    <td className="num">{p.count}</td>
                    <td className="num">{p.consumed}</td>
                    <td className="num">{(p.revenue ?? 0).toLocaleString()} {p.currency}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <OrganiserTools event={event} onChanged={load} />

      <div className="card p-5 overflow-x-auto">
        <div className="flex flex-row justify-between items-center mb-3">
          <h2 className="font-display font-medium">Recent tickets</h2>
          {refreshedAt && (
            <div className="text-xs text-ink-soft">Updated {eventTime(refreshedAt).format("HH:mm:ss")}</div>
          )}
        </div>
        {recent.length === 0 && (
          <div className="text-sm text-ink-soft">
            No tickets yet. Share the public page so buyers can pay online.
          </div>
        )}
        {recent.length > 0 && (
          <table className="data-table">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Package</th>
                <th>Buyer</th>
                <th className="num">Paid</th>
                <th>Status</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((t) => (
                <tr key={t._id}>
                  <td className="nowrap tabular-nums">
                    <Link href={ticketPath(t)} className="link">{ticketRef(t)}</Link>
                  </td>
                  <td className="nowrap">{t.ticketPackage?.title}</td>
                  <td className="nowrap tabular-nums">{buyerPhone(t) ? `+${buyerPhone(t)}` : "—"}</td>
                  <td className="num">{t.complimentary ? "Free" : paidAmount(t) ? `${Number(paidAmount(t)).toLocaleString()} ${t.payment?.currency ?? ""}`.trim() : "—"}</td>
                  <td>
                    <span className={t.status === "consumed" ? "chip-ok" : "chip-muted"}>
                      {t.status === "consumed" ? "Checked in" : t.status === "pending" ? "Not used" : ticketStatus(t.status).label}
                    </span>
                  </td>
                  <td className="nowrap text-ink-soft">{eventTime(t.createdAt).format("D MMM, HH:mm")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
