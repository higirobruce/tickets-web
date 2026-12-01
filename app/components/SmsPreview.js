"use client";
import { useEffect, useRef, useState } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { api } from "../lib/api";

const STATUS = {
  sent: "Sent to the buyer when the ticket was issued.",
  unrouted: "Not sent: there is no SMS route for this country's numbers.",
  none: "Not sent: no phone number was given for this ticket.",
};

/** The message, with the ticket link picked out the way a phone shows it. */
function Bubble({ text, link }) {
  const [before, ...rest] = text.split(link);
  return (
    <div className="rounded-2xl rounded-tl-sm bg-mist px-4 py-3 text-sm leading-relaxed whitespace-pre-line break-words">
      {before}
      {rest.length > 0 && <span className="text-brand underline underline-offset-2">{link}</span>}
      {rest.join(link)}
    </div>
  );
}

/**
 * What a ticket's buyer got by SMS, exactly as it was built for them, with the QR code the link opens.
 * A dialog: Escape or a click outside closes it, and focus goes back to where it came from.
 */
export default function SmsPreview({ event, ticket, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const close = useRef(null);
  const key = ticket.code || ticket.number;

  useEffect(() => {
    api.get(`/events/${event}/tickets/${key}/sms`).then(setData).catch((err) => setError(`${err.message || err}`));
  }, [event, key]);

  useEffect(() => {
    const before = document.activeElement;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    close.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = scroll;
      before?.focus?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-night/60 p-3 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="sms-title" className="card w-full max-w-md max-h-[92vh] overflow-y-auto p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="sms-title" className="font-display font-medium text-lg">SMS preview</h2>
            <p className="text-sm text-ink-soft">
              {data ? `Ticket ${data.ticket}${data.package ? ` · ${data.package}` : ""}` : "Loading..."}
            </p>
          </div>
          <button ref={close} type="button" aria-label="Close" className="rounded-full p-1.5 text-ink-soft hover:bg-mist" onClick={onClose}>
            <XMarkIcon className="size-5" aria-hidden="true" />
          </button>
        </div>

        {error && <div role="alert" className="notice-bad">{error}</div>}

        {data && (
          <>
            <div className="space-y-1.5">
              <div className="text-xs text-ink-soft">To {data.to ? <span className="tabular-nums text-ink">{data.to}</span> : "no phone number"}</div>
              <Bubble text={data.text} link={data.link} />
              <div className="text-xs text-ink-soft tabular-nums">
                {data.characters} of {data.perMessage} characters · {data.messages === 1 ? "1 SMS" : `${data.messages} SMS`}
                {data.unicode && " · has special characters, so each SMS holds fewer"}
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-[var(--radius-control)] bg-brand-soft p-3">
              {data.qrCode && <img src={data.qrCode} alt="The ticket's QR code" className="size-24 rounded bg-white p-1 shrink-0" />}
              <p className="text-sm">
                The link opens this ticket with its QR code. Every ticket has its own link.
                <a href={`/t/${key}`} target="_blank" rel="noreferrer" className="link block mt-1">Open the ticket page</a>
              </p>
            </div>

            <p className={`text-xs ${data.status === "sent" ? "text-ink-soft" : "text-warn"}`}>{STATUS[data.status] || STATUS.sent}</p>
          </>
        )}
        {!data && !error && <div className="text-sm text-ink-soft">Building the message...</div>}
      </div>
    </div>
  );
}
