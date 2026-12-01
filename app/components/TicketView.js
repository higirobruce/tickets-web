"use client";
import { API_URL, api } from "@/app/lib/api";
import { useRouter, useSearchParams } from "next/navigation";
import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CheckBadgeIcon, QrCodeIcon } from "@heroicons/react/24/outline";
import Admin from "@/app/admin/page";
import Loader from "@/app/components/Loader";
import Message from "@/app/components/Message";
import { eventPath, ticketStatus } from "@/app/lib/events";
import { ticketRef } from "@/app/lib/tickets";
import { eventTime, formatDateTime } from "@/app/lib/format";
import { getSession, readError } from "@/app/lib/session";

/** Opens a ticket by its code, or the number of a ticket sold before codes. */
async function getTicket(key) {
  return api.get(`/tickets/${encodeURIComponent(key)}`, { auth: false });
}

/** Links sent before tickets had codes could hold a database id. They are no longer accepted. */
const isOldLink = (key) => /^[0-9a-f]{24}$/i.test(key);

/** Marks the ticket consumed. The backend records who did it from the token. */
async function consumeTicket(ticket) {
  return api.post(`/tickets/consume/${ticket.code || ticket.number}`);
}

function Stub({ ticket, event }) {
  const consumed = ticket.status === "consumed";
  const status = ticketStatus(ticket.status);
  return (
    <div className="card overflow-hidden">
      <div className="bg-night text-white p-5 space-y-1">
        <div className="text-xs text-white/70">TikEventz ticket</div>
        <h1 className="font-display font-medium text-xl leading-snug">{event?.title || ticket.ticketPackage?.title || "Ticket"}</h1>
        {event && (
          <div className="text-sm text-white/80">
            {formatDateTime(event.date)} · {event.location}
          </div>
        )}
      </div>
      <div className="border-t border-dashed border-mist" />
      <div className="p-5 grid justify-items-center text-center gap-5 sm:grid-cols-[auto_1fr] sm:justify-items-start sm:text-left sm:items-center">
        {ticket.qrCode ? (
          <Image width={176} height={176} src={ticket.qrCode} alt="Ticket QR code" className={consumed ? "opacity-40" : ""} />
        ) : (
          <QrCodeIcon className="w-24 h-24 text-mist" />
        )}
        <dl className="space-y-2 text-sm">
          <div>
            <dt className="text-ink-soft">Ticket code</dt>
            <dd className="font-display font-semibold text-2xl tabular-nums whitespace-nowrap">{ticketRef(ticket)}</dd>
          </div>
          <div>
            <dt className="text-ink-soft">Package</dt>
            <dd className="font-medium">{ticket.ticketPackage?.title} · {ticket.ticketPackage?.price?.toLocaleString()} {ticket.ticketPackage?.currency}</dd>
          </div>
          <div>
            <dt className="text-ink-soft">Status</dt>
            <dd>
              <span className={status.chip}>{status.label}</span>
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

/**
 * Ticket stub with the consume flow for logged-in staff, inline login otherwise,
 * and a read-only view when `?showOnly=1` (the SMS / QR link).
 */
export default function TicketView({ id }) {
  let [user, setUser] = useState(null);
  let [ticket, setTicket] = useState(null);
  let [event, setEvent] = useState(null);
  let [loading, setLoading] = useState(true);
  let [error, setError] = useState(null);
  let [notice, setNotice] = useState(null);
  let [confirming, setConfirming] = useState(false);
  let [consuming, setConsuming] = useState(false);
  let router = useRouter();
  const searchParams = useSearchParams();
  const showOnly = searchParams.get("showOnly");

  useEffect(() => {
    setUser(getSession()?.user || null);
    setLoading(true);
    getTicket(id)
      .then(async (t) => {
        setTicket(t);
        // The ticket brings its event's name, date and place; an older API needs a second look.
        if (t?.about) setEvent(t.about);
        else if (t?.event) setEvent(await api.get(`/events/${t.event}`, { auth: false }).catch(() => null));
      })
      .catch((err) => setError(isOldLink(id) ? "This link no longer opens the ticket" : `${err.message || err}`))
      .finally(() => setLoading(false));
  }, [id]);

  function handleConsumeTicket() {
    setConsuming(true);
    setError(null);
    consumeTicket(ticket)
      .then((res) => {
        if (res.status === "consumed") {
          setNotice("Ticket admitted");
          setTicket(res);
          setConfirming(false);
        } else setError("The ticket could not be admitted.");
      })
      .catch((err) => {
        setError(`${err.message || err}`);
        if (!getSession()) setUser(null);
      })
      .finally(() => setConsuming(false));
  }

  if (loading) return <Loader />;
  if (error && !ticket) {
    return (
      <Message title={error} text="Check the link in your SMS, or ask at the gate with your ticket code.">
        <Link href="/" className="btn-primary">Back to events</Link>
      </Message>
    );
  }

  return (
    <main className="page py-8">
      <div className="max-w-md mx-auto space-y-4">
        {ticket && (user || showOnly) && (
          <>
            <Stub ticket={ticket} event={event} />
            {error && <div role="alert" className="notice-bad">{error}</div>}
            {notice && <div className="notice-ok">{notice}</div>}

            {showOnly && ticket.status !== "consumed" && (
              <p className="text-sm text-ink-soft text-center">Show this QR code at the gate. A screenshot works too.</p>
            )}

            {user && ticket.status === "pending" && !showOnly && !confirming && (
              <div className="flex gap-3">
                <button type="button" onClick={() => setConfirming(true)} className="btn-primary flex-1" disabled={consuming}>
                  Admit ticket
                </button>
                <button type="button" className="btn-ghost" onClick={() => router.push("/")}>Cancel</button>
              </div>
            )}

            {user && ticket.status === "pending" && confirming && (
              <div className="card p-4 space-y-3">
                <p className="text-sm">Admit this ticket? It cannot be used again afterwards.</p>
                <div className="flex gap-3">
                  <button type="button" onClick={handleConsumeTicket} className="btn-primary flex-1" disabled={consuming}>
                    {consuming ? "Admitting..." : "Confirm"}
                  </button>
                  <button type="button" onClick={() => setConfirming(false)} className="btn-ghost" disabled={consuming}>Cancel</button>
                </div>
              </div>
            )}

            {ticket.status === "consumed" && (
              <div className="rounded-[var(--radius-control)] bg-ok-soft text-ok p-4 flex items-start gap-3">
                <CheckBadgeIcon className="w-7 h-7 shrink-0" />
                <div className="text-sm">
                  <div className="font-semibold">Ticket already used</div>
                  <div>Admitted {eventTime(ticket.updatedAt).format("D MMM YYYY, HH:mm:ss")}</div>
                </div>
              </div>
            )}

            {(event?.slug || event?._id) && (
              <div className="text-center">
                <Link href={eventPath(event)} className="text-sm link">Event page</Link>
              </div>
            )}
          </>
        )}

        {ticket && !showOnly && !user && (
          <>
            <p className="text-sm text-ink-soft text-center">Gate staff: log in to admit this ticket.</p>
            <Admin dashboard={false} onLogin={(u) => setUser(u)} />
          </>
        )}
      </div>
    </main>
  );
}
