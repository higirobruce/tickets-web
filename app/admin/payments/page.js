"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/app/lib/api";
import { getSession } from "@/app/lib/session";
import useProviders from "@/app/hooks/useProviders";
import Loader from "@/app/components/Loader";
import Message from "@/app/components/Message";
import { eventTime } from "@/app/lib/format";

const STATUS_FILTERS = ["PENDING", "FAILED", "SUCCESSFUL", "EXPIRED", "All"];
const CHIP = {
  SUCCESSFUL: "chip-ok",
  FAILED: "chip-bad",
  EXPIRED: "chip-muted",
  PENDING: "chip-warn",
  ISSUING: "chip-warn",
};

/** Admin view of payment attempts across providers, with a manual "verify now" per row. */
export default function Payments() {
  const { providers } = useProviders();
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("PENDING");
  const [provider, setProvider] = useState("All");
  const [payments, setPayments] = useState(null);
  const [error, setError] = useState(null);
  const [checks, setChecks] = useState({}); // refId -> { busy, text, bad }

  function load() {
    const params = new URLSearchParams();
    if (status !== "All") params.set("status", status);
    if (provider !== "All") params.set("provider", provider);
    const query = params.toString();
    setError(null);
    return api
      .get(`/admin/payments${query ? `?${query}` : ""}`)
      .then((res) => setPayments(res.payments || []))
      .catch((err) => setError(`${err.message || err}`));
  }

  useEffect(() => {
    setUser(getSession()?.user || null);
  }, []);
  useEffect(() => {
    setPayments(null);
    load();
  }, [status, provider]);

  async function verify(refId) {
    setChecks((c) => ({ ...c, [refId]: { busy: true } }));
    try {
      const res = await api.post(`/admin/payments/${refId}/verify`);
      const text = res.reason ? `${res.status}: ${res.reason}` : res.status;
      setChecks((c) => ({ ...c, [refId]: { text, bad: res.status === "FAILED" } }));
      load();
    } catch (err) {
      setChecks((c) => ({ ...c, [refId]: { text: `${err.message || err}`, bad: true } }));
    }
  }

  if (user && user.role !== "admin") {
    return (
      <Message title="Admins only" text="This page is for platform admins.">
        <Link href="/organiser" className="btn-primary">My events</Link>
      </Message>
    );
  }

  return (
    <main className="page py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="page-title">Payments</h1>
        <Link href="/admin/platform" className="btn-ghost btn-sm">Platform overview</Link>
      </div>

      <div className="flex flex-wrap gap-4 items-end">
        <div>
          <label htmlFor="status" className="label">Status</label>
          <select id="status" className="input !w-40 py-1.5" value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUS_FILTERS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="provider" className="label">Provider</label>
          <select id="provider" className="input !w-40 py-1.5" value={provider} onChange={(e) => setProvider(e.target.value)}>
            <option value="All">All</option>
            {providers.map((p) => <option key={p.id} value={p.id}>{p.id}</option>)}
          </select>
        </div>
        <button type="button" className="btn-ghost btn-sm" onClick={load}>Refresh</button>
      </div>

      {error && <div className="notice-bad max-w-md">{error}</div>}
      {!payments && !error && <Loader />}
      {payments && (
        <div className="card overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Ref</th>
                <th>Provider</th>
                <th>Status</th>
                <th className="num">Amount</th>
                <th>Phone</th>
                <th className="num">Qty</th>
                <th>Created</th>
                <th>Issue error</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => {
                const check = checks[p.refId];
                return (
                  <tr key={p.refId}>
                    <td className="font-mono" title={p.refId}>
                      {String(p.refId).slice(0, 8)}
                      {p.transactionId && <div className="text-xs text-ink-soft nowrap">ID {p.transactionId}</div>}
                    </td>
                    <td>{p.provider}</td>
                    <td><span className={CHIP[p.status] || "chip-muted"}>{p.status}</span></td>
                    <td className="num">
                      {p.amount != null ? `${Number(p.amount).toLocaleString()} ${p.currency || ""}`.trim() : "—"}
                    </td>
                    <td className="nowrap tabular-nums">{p.phone ? `+${p.phone}` : "—"}</td>
                    <td className="num">{p.quantity ?? "—"}</td>
                    <td className="nowrap text-ink-soft">{eventTime(p.createdAt).format("D MMM, HH:mm")}</td>
                    <td className="min-w-40 text-bad text-xs">{p.issueError || ""}</td>
                    <td className="nowrap">
                      <button type="button" className="btn-secondary btn-sm" disabled={check?.busy} onClick={() => verify(p.refId)}>
                        {check?.busy ? "Checking..." : "Verify now"}
                      </button>
                      {check?.text && (
                        <div className={`text-xs mt-1 ${check.bad ? "text-bad" : "text-ink-soft"}`}>{check.text}</div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {payments.length === 0 && (
                <tr><td colSpan="9" className="!py-6 text-ink-soft">No payments match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
