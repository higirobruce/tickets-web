"use client";
import { useState } from "react";
import Link from "next/link";
import { EyeIcon } from "@heroicons/react/24/outline";
import { ticketStatus } from "../lib/events";
import { eventTime } from "../lib/format";
import { ticketPath, ticketRef } from "../lib/tickets";
import useListControls from "../hooks/useListControls";
import useServerList from "../hooks/useServerList";
import { FilterField, PerPage, SearchField } from "./ListTools";
import Pager, { placeOf } from "./Pager";
import SmsPreview from "./SmsPreview";
import TicketPrintBar, { Tick, canPrint } from "./TicketPrintBar";

const buyerPhone = (t) => t.phone ?? t.payment?.phone ?? t.momoPayload?.payer?.partyId;
const paidAmount = (t) => t.payment?.amount ?? t.momoPayload?.amount;
const STATUSES = [
  ["", "All tickets"],
  ["paid", "Paid tickets"],
  ["free", "Complimentary"],
  ["pending", "Not used"],
  ["consumed", "Checked in"],
];

/**
 * An event's tickets, a page at a time, newest first. Search finds a ticket by its code, the buyer's
 * phone, name or email, the name on a free ticket, or the package; the filter narrows to used, unused or
 * free tickets. Complimentary tickets that are not used can be ticked and printed; the ticks stay while
 * paging and searching. `refreshedAt` is when the dashboard last refreshed; the list reloads with it.
 */
export default function TicketList({ event, refreshedAt }) {
  const list = useListControls();
  const [status, setStatus] = useState("");
  const { data, error, loading, reload } = useServerList(
    `/events/${event}/tickets`,
    { q: list.search, status, page: list.page, size: list.size, at: refreshedAt?.getTime() },
    { onPage: list.setPage }
  );
  const [previewing, setPreviewing] = useState(null); // the ticket whose SMS is open
  const filtered = Boolean(list.search || status);
  const clear = () => { list.clear(); setStatus(""); };
  const [chosen, setChosen] = useState(() => new Set()); // ids of the tickets to print
  const printable = data?.printable;
  const ticking = Boolean(printable?.total) || chosen.size > 0;
  const onPage = (data?.tickets || []).filter(canPrint).map((t) => t._id);
  const ticked = onPage.filter((id) => chosen.has(id)).length;
  const choose = (ids, on) => setChosen((before) => {
    const next = new Set(before);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    return next;
  });

  return (
    <section aria-label="Tickets" className="card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base">Tickets</h2>
        <div className="text-xs text-ink-soft tabular-nums">
          {data && <>{data.total.toLocaleString()} {filtered ? "found" : data.total === 1 ? "ticket" : "tickets"}</>}
          {refreshedAt && <> · Updated {eventTime(refreshedAt).format("HH:mm:ss")}</>}
        </div>
      </div>

      <div className="flex flex-wrap gap-3 items-end">
        <SearchField id="ticket-search" value={list.text} onChange={list.setText} placeholder="Code, phone, name or package" />
        <FilterField id="ticket-status" label="Show" value={status} onChange={(v) => { setStatus(v); list.first(); }} options={STATUSES} />
        <PerPage id="ticket-size" value={list.size} onChange={list.setSize} />
      </div>

      {error && <div role="alert" className="notice-bad">{error}</div>}
      {!data && !error && <div className="text-sm text-ink-soft">Loading tickets...</div>}

      {data && data.total === 0 && (
        <div className="text-sm text-ink-soft">
          {filtered ? (
            <>No tickets match. <button type="button" className="link" onClick={clear}>Show all tickets</button></>
          ) : (
            "No tickets yet. Share the public page so buyers can find your event."
          )}
        </div>
      )}

      {ticking && <p className="text-xs text-muted">Complimentary tickets that are not used can be printed: tick them, then print. Paid tickets are not printed.</p>}

      {data && data.total > 0 && (
        <>
          <div className={`overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <table className="data-table">
              <thead>
                <tr>
                  {ticking && (
                    <th className="!w-10">
                      <Tick label="Select the printable tickets on this page" checked={onPage.length > 0 && ticked === onPage.length} some={ticked > 0 && ticked < onPage.length} disabled={!onPage.length} onChange={(on) => choose(onPage, on)} />
                    </th>
                  )}
                  <th>Ticket</th>
                  <th>Package</th>
                  <th>Buyer</th>
                  <th className="num">Paid</th>
                  <th>Status</th>
                  <th>When</th>
                  <th className="text-center">SMS</th>
                </tr>
              </thead>
              <tbody>
                {data.tickets.map((t) => (
                  <tr key={t._id} className={chosen.has(t._id) ? "bg-brand-soft/50" : undefined}>
                    {ticking && (
                      <td>
                        {canPrint(t) && <Tick label={`Select ticket ${ticketRef(t)}`} checked={chosen.has(t._id)} onChange={(on) => choose([t._id], on)} />}
                      </td>
                    )}
                    <td className="nowrap tabular-nums">
                      <Link href={ticketPath(t)} className="link">{ticketRef(t)}</Link>
                    </td>
                    <td className="nowrap">{t.ticketPackage?.title}</td>
                    <td className="nowrap tabular-nums">
                      {t.complimentary && t.note && <div className="font-medium">{t.note}</div>}
                      {buyerPhone(t) ? `+${buyerPhone(t)}` : t.buyer?.name || (t.complimentary && t.note ? null : "—")}
                    </td>
                    <td className="num">{t.complimentary ? "Free" : paidAmount(t) ? `${Number(paidAmount(t)).toLocaleString()} ${t.payment?.currency ?? ""}`.trim() : "—"}</td>
                    <td>
                      <span className={t.status === "consumed" ? "chip-ok" : "chip-muted"}>
                        {t.status === "consumed" ? "Checked in" : t.status === "pending" ? "Not used" : ticketStatus(t.status).label}
                      </span>
                    </td>
                    <td className="nowrap text-ink-soft">{eventTime(t.createdAt).format("D MMM, HH:mm")}</td>
                    <td className="text-center">
                      <button type="button" className="rounded-full p-1.5 text-brand hover:bg-brand-soft" title="SMS and email" aria-label={`SMS and email for ${ticketRef(t)}`} onClick={() => setPreviewing(t)}>
                        <EyeIcon className="size-5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager {...placeOf(data, data.tickets.length)} onPage={list.setPage} />
        </>
      )}
      <TicketPrintBar event={event} chosen={chosen} matching={printable?.matching ?? 0} query={{ q: list.search, status }} onChosen={setChosen} onRefused={reload} />
      {previewing && <SmsPreview event={event} ticket={previewing} onClose={() => setPreviewing(null)} onResent={reload} />}
    </section>
  );
}
