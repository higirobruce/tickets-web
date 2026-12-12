"use client";
import { useState } from "react";
import Link from "next/link";
import { EyeIcon } from "@heroicons/react/24/outline";
import { ticketStatus } from "../lib/events";
import { msg } from "../lib/i18n/core";
import { useT } from "../lib/i18n/client";
import { entryOf, ticketPath, ticketRef } from "../lib/tickets";
import useListControls from "../hooks/useListControls";
import useServerList from "../hooks/useServerList";
import { FilterField, PerPage, SearchField } from "./ListTools";
import Pager, { placeOf } from "./Pager";
import SmsPreview from "./SmsPreview";
import TicketPrintBar, { Tick, canPrint } from "./TicketPrintBar";
import useUser from "../hooks/useUser";
import { may } from "../lib/rights";

const buyerPhone = (ticket) => ticket.phone ?? ticket.payment?.phone ?? ticket.momoPayload?.payer?.partyId;
const paidAmount = (ticket) => ticket.payment?.amount ?? ticket.momoPayload?.amount;
const STATUSES = [
  ["", msg("All tickets")],
  ["paid", msg("Paid tickets")],
  ["free", msg("Complimentary")],
  ["pending", msg("Not used")],
  ["consumed", msg("Checked in")],
  ["reversed", msg("Reversed")],
];

/**
 * An event's tickets, a page at a time, newest first. Search finds a ticket by its code, the buyer's
 * phone, name or email, the name on a free ticket, or the package; the filter narrows to used, unused or
 * free tickets. Complimentary tickets that are not used can be ticked and printed; the ticks stay while
 * paging and searching. `refreshedAt` is when the dashboard last refreshed; the list reloads with it.
 */
/** Used or not; a ticket that admits several people and is part way through says how many are in. */
function StatusChip({ ticket, event }) {
  const t = useT();
  const { admits, entered } = entryOf(ticket, event);
  if (ticket.status === "reversed") return <span className="chip-bad">{ticket.complimentary ? t("Cancelled") : t("Reversed")}</span>;
  if (admits > 1 && ticket.status !== "consumed" && entered > 0) return <span className="chip-muted">{t("{entered} of {admits} in", { entered, admits })}</span>;
  return (
    <span className={ticket.status === "consumed" ? "chip-ok" : "chip-muted"}>
      {ticket.status === "consumed" ? t("Checked in") : ticket.status === "pending" ? t("Not used") : t(ticketStatus(ticket.status).label)}
    </span>
  );
}

export default function TicketList({ event, refreshedAt }) {
  const t = useT();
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
  const user = useUser();
  const money = may(user, "revenue");
  const prints = may(user, "complimentary");
  const printable = data?.printable;
  const ticking = prints && (Boolean(printable?.total) || chosen.size > 0);
  const onPage = (data?.tickets || []).filter(canPrint).map((ticket) => ticket._id);
  const ticked = onPage.filter((id) => chosen.has(id)).length;
  const choose = (ids, on) => setChosen((before) => {
    const next = new Set(before);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    return next;
  });

  return (
    <section aria-label={t("Tickets")} className="card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base">{t("Tickets")}</h2>
        <div className="text-xs text-ink-soft tabular-nums">
          {data && (filtered ? t.n(data.total, "{count} found", "{count} found") : t.n(data.total, "{count} ticket", "{count} tickets"))}
          {refreshedAt && <> · {t("Updated {time}", { time: t.date(refreshedAt, "HH:mm:ss") })}</>}
        </div>
      </div>

      <div className="flex flex-wrap gap-3 items-end">
        <SearchField id="ticket-search" value={list.text} onChange={list.setText} placeholder={t("Code, phone, name or package")} />
        <FilterField id="ticket-status" label={t("Show")} value={status} onChange={(v) => { setStatus(v); list.first(); }} options={STATUSES.map(([value, label]) => [value, t(label)])} />
        <PerPage id="ticket-size" value={list.size} onChange={list.setSize} />
      </div>

      {error && <div role="alert" className="notice-bad">{error}</div>}
      {!data && !error && <div className="text-sm text-ink-soft">{t("Loading tickets...")}</div>}

      {data && data.total === 0 && (
        <div className="text-sm text-ink-soft">
          {filtered ? (
            <>{t("No tickets match.")} <button type="button" className="link" onClick={clear}>{t("Show all tickets")}</button></>
          ) : (
            t("No tickets yet. Share the public page so buyers can find your event.")
          )}
        </div>
      )}

      {ticking && <p className="text-xs text-muted">{t("Complimentary tickets that are not used can be printed: tick them, then print. Paid tickets are not printed.")}</p>}

      {data && data.total > 0 && (
        <>
          <div className={`overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <table className="data-table">
              <thead>
                <tr>
                  {ticking && (
                    <th className="!w-10">
                      <Tick label={t("Select the printable tickets on this page")} checked={onPage.length > 0 && ticked === onPage.length} some={ticked > 0 && ticked < onPage.length} disabled={!onPage.length} onChange={(on) => choose(onPage, on)} />
                    </th>
                  )}
                  <th>{t("Ticket")}</th>
                  <th>{t("Package")}</th>
                  <th>{t("Buyer")}</th>
                  {money && <th className="num">{t("Paid")}</th>}
                  <th>{t("Status")}</th>
                  <th>{t("When")}</th>
                  <th className="text-center">SMS</th>
                </tr>
              </thead>
              <tbody>
                {data.tickets.map((ticket) => (
                  <tr key={ticket._id} className={ticket.status === "reversed" ? "bg-bad-soft" : chosen.has(ticket._id) ? "bg-brand-soft/50" : undefined}>
                    {ticking && (
                      <td>
                        {canPrint(ticket) && <Tick label={t("Select ticket {reference}", { reference: ticketRef(ticket) })} checked={chosen.has(ticket._id)} onChange={(on) => choose([ticket._id], on)} />}
                      </td>
                    )}
                    <td className="nowrap tabular-nums">
                      <Link href={ticketPath(ticket)} className="link">{ticketRef(ticket)}</Link>
                    </td>
                    <td className="nowrap">{ticket.ticketPackage?.title}</td>
                    <td className="nowrap tabular-nums">
                      {ticket.complimentary && ticket.note && <div className="font-medium">{ticket.note}</div>}
                      {buyerPhone(ticket) ? `+${buyerPhone(ticket)}` : ticket.buyer?.name || (ticket.complimentary && ticket.note ? null : "—")}
                    </td>
                    {money && <td className={`num ${ticket.status === "reversed" ? "line-through" : ""}`}>{ticket.complimentary ? t("Free") : paidAmount(ticket) ? `${t.num(paidAmount(ticket))} ${ticket.payment?.currency ?? ""}`.trim() : "—"}</td>}
                    <td>
                      <StatusChip ticket={ticket} event={event} />
                    </td>
                    <td className="nowrap text-ink-soft">{t.date(ticket.createdAt, "D MMM, HH:mm")}</td>
                    <td className="text-center">
                      <button type="button" className="rounded-full p-1.5 text-brand hover:bg-brand-soft" title={t("SMS and email")} aria-label={t("SMS and email for {reference}", { reference: ticketRef(ticket) })} onClick={() => setPreviewing(ticket)}>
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
      {prints && <TicketPrintBar event={event} chosen={chosen} matching={printable?.matching ?? 0} query={{ q: list.search, status }} onChosen={setChosen} onRefused={reload} />}
      {previewing && <SmsPreview event={event} ticket={previewing} onClose={() => setPreviewing(null)} onResent={reload} />}
    </section>
  );
}
