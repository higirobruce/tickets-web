"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownTrayIcon } from "@heroicons/react/24/outline";
import { api } from "@/app/lib/api";
import { getSession } from "@/app/lib/session";
import { download } from "@/app/lib/badges";
import useProviders from "@/app/hooks/useProviders";
import Loader from "@/app/components/Loader";
import { placeOf } from "@/app/components/Pager";
import { Updated } from "@/app/components/EventControls";
import useListControls, { PAGE_SIZES } from "@/app/hooks/useListControls";
import useServerList from "@/app/hooks/useServerList";
import Message from "@/app/components/Message";
import NoAccess from "@/app/components/NoAccess";
import { can } from "@/app/lib/rights";
import { eventTime, fromDateInput } from "@/app/lib/format";
import { msg } from "@/app/lib/i18n/core";
import { useT } from "@/app/lib/i18n/client";

const STATUS = {
  SUCCESSFUL: { label: msg("Paid"), chip: "chip-ok" },
  PENDING: { label: msg("Pending"), chip: "chip-warn" },
  FAILED: { label: msg("Failed"), chip: "chip-bad" },
  EXPIRED: { label: msg("Expired"), chip: "chip-muted" },
  ISSUING: { label: msg("Issuing"), chip: "chip-warn" },
  REVERSED: { label: msg("Reversed"), chip: "chip-bad" },
};
// The ids of the providers that are ordinary words, so they read in the chosen language.
msg("merchant");
msg("mock");
const FILTERS = ["SUCCESSFUL", "PENDING", "FAILED", "EXPIRED", "REVERSED"];
const DATES = [["30", msg("Last 30 days")], ["1", msg("Today")], ["7", msg("Last 7 days")], ["all", msg("All time")], ["custom", msg("Custom range…")]];

/** The instants a date choice covers, by the calendar where the events are. */
function period(choice, custom) {
  const day = (value) => fromDateInput(`${value}T00:00`);
  if (choice === "custom") {
    return {
      from: custom.from ? day(custom.from) : "",
      to: custom.to ? day(eventTime(day(custom.to)).add(1, "day").format("YYYY-MM-DD")) : "",
    };
  }
  if (choice === "all") return { from: "", to: "" };
  return { from: day(eventTime(new Date()).subtract(Number(choice) - 1, "day").format("YYYY-MM-DD")), to: "" };
}

/** A phone with its middle hidden, so a screen can be shown around. Tapping it shows the whole number. */
function Phone({ number }) {
  const t = useT();
  const [shown, setShown] = useState(false);
  if (!number) return "—";
  const digits = String(number);
  const hidden = digits.length >= 9 ? `+${digits.slice(0, 3)} ${digits.slice(3, 5)}••••${digits.slice(-2)}` : `••••${digits.slice(-2)}`;
  return (
    <button type="button" className="tabular-nums cursor-pointer hover:text-brand" title={shown ? t("Hide the number") : t("Show the number")} aria-pressed={shown} onClick={() => setShown(!shown)}>
      {shown ? `+${digits}` : hidden}
    </button>
  );
}

function Select({ id, label, value, onChange, options, grow = "flex-1 basis-32" }) {
  return (
    <div className={grow}>
      <label htmlFor={id} className="label">{label}</label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </div>
  );
}

/** Every payment attempt across providers, for support: filters, counts, export, and "verify now". */
export default function Payments() {
  const t = useT();
  const { providers } = useProviders();
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("");
  const [provider, setProvider] = useState("");
  const [date, setDate] = useState("30");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [event, setEvent] = useState("");
  const [events, setEvents] = useState([]);
  const list = useListControls();
  const filters = { status, provider, event, ...period(date, custom), q: list.search };
  const { data, error, loading, reload } = useServerList("/admin/payments", { ...filters, page: list.page, size: list.size }, { enabled: can(user, "payments.view"), onPage: list.setPage });
  const payments = data?.payments || null;
  const [loadedAt, setLoadedAt] = useState(null);
  const [checks, setChecks] = useState({}); // refId -> { busy, text, bad }
  const [exporting, setExporting] = useState({ busy: false, error: null });

  useEffect(() => {
    const viewer = getSession()?.user || null;
    setUser(viewer);
    if (can(viewer, "payments.view")) api.get("/events/mine").then(setEvents).catch(() => setEvents([]));
  }, []);
  useEffect(() => { if (data) setLoadedAt(new Date()); }, [data]);

  const change = (set) => (value) => { set(value); list.first(); };
  const narrowed = Boolean(status || provider || event || list.search || date !== "30");
  const showAll = () => { setStatus(""); setProvider(""); setEvent(""); setDate("all"); list.clear(); };

  async function verify(refId) {
    setChecks((c) => ({ ...c, [refId]: { busy: true } }));
    try {
      const res = await api.post(`/admin/payments/${refId}/verify`);
      const label = STATUS[res.status] ? t(STATUS[res.status].label) : res.status;
      setChecks((c) => ({ ...c, [refId]: { text: res.reason ? t("{label}: {value}", { label, value: t(res.reason) }) : label, bad: res.status === "FAILED" } }));
      reload();
    } catch (err) {
      setChecks((c) => ({ ...c, [refId]: { text: `${err.message || err}`, bad: true } }));
    }
  }

  async function exportCsv() {
    setExporting({ busy: true, error: null });
    try {
      const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
      download(t("payments.csv"), await api.blob(`/admin/payments.csv?${params}`));
      setExporting({ busy: false, error: null });
    } catch (err) {
      setExporting({ busy: false, error: `${err.message || err}` });
    }
  }

  if (user?.role === "platform" && !can(user, "payments.view")) return <NoAccess user={user} />;
  if (user && user.role !== "platform" && !can(user, "payments.view")) {
    return (
      <Message title={t("Admins only")} text={t("This page is for platform admins.")}>
        <Link href="/organiser" className="btn-primary">{t("Events")}</Link>
      </Message>
    );
  }

  const place = data ? placeOf(data, data.payments.length) : null;

  return (
    <main className="page py-9 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="page-title">{t("Payments")}</h1>
        <div className="flex flex-wrap gap-2.5">
          {can(user, "desk") && <Link href="/agent" className="btn-ghost">{t("Merchant payments")}</Link>}
          <button type="button" className="btn-ghost" disabled={exporting.busy} onClick={exportCsv}>
            <ArrowDownTrayIcon aria-hidden="true" className="size-4" />
            {exporting.busy ? t("Exporting...") : t("Export CSV")}
          </button>
        </div>
      </div>
      {exporting.error && <div role="alert" className="notice-bad">{exporting.error}</div>}

      <div role="search" className="card flex flex-wrap items-end gap-3 px-[18px] py-4">
        <div className="flex-[2] basis-64">
          <label htmlFor="payment-search" className="label">{t("Search")}</label>
          <input id="payment-search" type="search" className="input" autoComplete="off" placeholder={t("Reference, transaction ID, merchant, phone or buyer")} value={list.text} onChange={(e) => list.setText(e.target.value)} />
        </div>
        <Select id="status" label={t("Status")} value={status} onChange={change(setStatus)} options={[["", t("All")], ...FILTERS.map((s) => [s, t(STATUS[s].label)])]} />
        <Select id="provider" label={t("Provider")} value={provider} onChange={change(setProvider)} options={[["", t("All")], ...providers.map((p) => [p.id, t(p.id)])]} />
        <Select id="date" label={t("Date")} value={date} onChange={change(setDate)} options={DATES.map(([v, label]) => [v, t(label)])} grow="flex-1 basis-36" />
        <Select id="event" label={t("Event")} value={event} onChange={change(setEvent)} options={[["", t("All events")], ...events.map((e) => [e._id, e.title])]} grow="flex-1 basis-44 min-w-0" />
        {date === "custom" && (
          <div className="flex w-full flex-wrap gap-3">
            {[["from", t("From")], ["to", t("To")]].map(([key, label]) => (
              <div key={key} className="basis-44">
                <label htmlFor={`date-${key}`} className="label">{label}</label>
                <input id={`date-${key}`} type="date" className="input" value={custom[key]} onChange={(e) => change(setCustom)({ ...custom, [key]: e.target.value })} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {data && FILTERS.filter((s) => s !== "EXPIRED" || data.counts.EXPIRED > 0 || status === s).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={status === s}
            onClick={() => change(setStatus)(status === s ? "" : s)}
            className="rounded-full bg-surface px-3.5 py-1.5 text-[13px] ring-1 ring-mist cursor-pointer hover:bg-brand-soft aria-pressed:bg-brand-soft aria-pressed:ring-brand"
          >
            {t(STATUS[s].label)} <strong className="tabular-nums">{t.num(data.counts[s])}</strong>
          </button>
        ))}
        <span className="ml-auto"><Updated at={loadedAt} onRefresh={reload} /></span>
      </div>

      {error && (
        <div role="alert" className="notice-bad max-w-md">
          {error} <button type="button" className="link" onClick={reload}>{t("Try again")}</button>
        </div>
      )}
      {!payments && !error && <Loader />}
      {payments && (
        <section aria-label={t("Payments")} className="card overflow-hidden">
          <div className={`overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("Reference")}</th>
                  <th>{t("Event · Package")}</th>
                  <th>{t("Provider")}</th>
                  <th>{t("Status")}</th>
                  <th className="num">{t("Amount")}</th>
                  <th>{t("Phone")}</th>
                  <th className="num">{t("Qty")}</th>
                  <th>{t("Created")}</th>
                  <th aria-label={t("Actions")} />
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => {
                  const check = checks[p.refId];
                  const shown = STATUS[p.status] ? { label: t(STATUS[p.status].label), chip: STATUS[p.status].chip } : { label: p.status, chip: "chip-muted" };
                  return (
                    <tr key={p.refId} className={p.status === "REVERSED" ? "bg-bad-soft" : undefined}>
                      <td className="font-medium" title={p.refId}>
                        {String(p.refId).slice(0, 8)}
                        {p.transactionId && <div className="text-xs font-normal text-muted nowrap">{t("ID {id}", { id: p.transactionId })}</div>}
                      </td>
                      <td className="min-w-40">{[p.eventTitle, p.packageTitle].filter(Boolean).join(" · ") || "—"}</td>
                      <td className="text-ink-soft">
                        {t(p.provider)}
                        {p.merchant && <div className="text-xs max-w-40 break-words">{p.merchant.code} · {p.merchant.name}</div>}
                      </td>
                      <td>
                        <span className={shown.chip}>{shown.label}</span>
                        {p.issueError && <div className="mt-1 max-w-52 text-xs text-bad">{t(p.issueError)}</div>}
                        {p.reversal && <div className="mt-1 max-w-52 text-xs text-bad">{t("By {name}, {date}: {reason}", { name: p.reversal.by ? t(p.reversal.by) : "—", date: t.date(p.reversal.at, "D MMM, HH:mm"), reason: p.reversal.reason })}</div>}
                      </td>
                      <td className={`num font-semibold ${p.status === "REVERSED" ? "line-through" : ""}`}>{p.amount != null ? `${t.num(p.amount)} ${p.currency || ""}`.trim() : "—"}</td>
                      <td className="nowrap text-ink-soft"><Phone number={p.phone} /></td>
                      <td className="num">{p.quantity ?? "—"}</td>
                      <td className="nowrap text-ink-soft">{t.date(p.createdAt, "D MMM, HH:mm")}</td>
                      <td className="nowrap">
                        {can(user, "payments.manage") && p.status !== "REVERSED" && (p.status !== "SUCCESSFUL" || p.issueError) && (
                          <button type="button" className="btn-ghost btn-sm" disabled={check?.busy} onClick={() => verify(p.refId)}>
                            {check?.busy ? t("Checking...") : t("Verify now")}
                          </button>
                        )}
                        {check?.text && <div className={`text-xs mt-1 max-w-48 whitespace-normal ${check.bad ? "text-bad" : "text-ink-soft"}`}>{check.text}</div>}
                      </td>
                    </tr>
                  );
                })}
                {payments.length === 0 && (
                  <tr>
                    <td colSpan="9" className="!py-6 text-ink-soft">
                      {t("No payments match.")} {(narrowed || date !== "all") && <button type="button" className="link" onClick={showAll}>{t("Show all payments")}</button>}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hair px-[18px] py-3 text-[13px] text-ink-soft">
            <label className="flex items-center gap-2">
              {t("Rows per page")}
              <select className="input !min-h-9 !w-20 !py-1" value={list.size} onChange={(e) => list.setSize(e.target.value)}>
                {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <nav aria-label={t("Pages")} className="flex items-center gap-3 tabular-nums">
              {place.total > 0 && <span>{t("{from}–{to} of {total}", { from: t.num(place.from), to: t.num(place.to), total: t.num(place.total) })}</span>}
              {place.pages > 1 && <button type="button" className="btn-ghost btn-sm" disabled={place.page <= 1} onClick={() => list.setPage(place.page - 1)}>{t("Previous")}</button>}
              <span>{place.pages > 1 ? t("Page {page} of {pages}", { page: place.page, pages: place.pages }) : t("Page {page}", { page: place.page })}</span>
              {place.pages > 1 && <button type="button" className="btn-ghost btn-sm" disabled={place.page >= place.pages} onClick={() => list.setPage(place.page + 1)}>{t("Next")}</button>}
            </nav>
          </div>
        </section>
      )}
    </main>
  );
}
