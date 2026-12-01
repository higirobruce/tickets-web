"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/app/lib/api";
import { getSession } from "@/app/lib/session";
import useProviders from "@/app/hooks/useProviders";
import Loader from "@/app/components/Loader";
import Pager, { placeOf } from "@/app/components/Pager";
import { FilterField, PerPage, SearchField } from "@/app/components/ListTools";
import useListControls from "@/app/hooks/useListControls";
import useServerList from "@/app/hooks/useServerList";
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
  const list = useListControls();
  const { data, error, loading, reload } = useServerList("/admin/payments", {
    status: status === "All" ? "" : status,
    provider: provider === "All" ? "" : provider,
    q: list.search,
    page: list.page,
    size: list.size,
  }, { onPage: list.setPage });
  const payments = data?.payments || null;
  const [checks, setChecks] = useState({}); // refId -> { busy, text, bad }

  useEffect(() => {
    setUser(getSession()?.user || null);
  }, []);

  async function verify(refId) {
    setChecks((c) => ({ ...c, [refId]: { busy: true } }));
    try {
      const res = await api.post(`/admin/payments/${refId}/verify`);
      const text = res.reason ? `${res.status}: ${res.reason}` : res.status;
      setChecks((c) => ({ ...c, [refId]: { text, bad: res.status === "FAILED" } }));
      reload();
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
        <SearchField id="payment-search" value={list.text} onChange={list.setText} placeholder="Reference, transaction ID, phone or buyer" />
        <FilterField id="status" label="Status" value={status} onChange={(v) => { setStatus(v); list.first(); }} options={STATUS_FILTERS.map((x) => [x, x])} />
        <FilterField id="provider" label="Provider" value={provider} onChange={(v) => { setProvider(v); list.first(); }} options={[["All", "All"], ...providers.map((p) => [p.id, p.id])]} />
        <PerPage id="payment-size" value={list.size} onChange={list.setSize} />
        <button type="button" className="btn-ghost btn-sm" onClick={reload}>Refresh</button>
      </div>

      {error && <div className="notice-bad max-w-md">{error}</div>}
      {!payments && !error && <Loader />}
      {payments && (
        <div className="space-y-4">
        <div className={`card overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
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
                <tr><td colSpan="9" className="!py-6 text-ink-soft">No payments match.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager {...placeOf(data, payments.length)} onPage={list.setPage} />
        </div>
      )}
    </main>
  );
}
