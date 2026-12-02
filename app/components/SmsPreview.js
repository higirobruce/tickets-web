"use client";
import { useEffect, useRef, useState } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { api } from "../lib/api";
import { countryExample, countryHint, countryIso, countryName, countryOf, isMobileIn, readNumber } from "../lib/phone";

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
export default function SmsPreview({ event, ticket, onClose, onResent }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [other, setOther] = useState("");
  const [picked, setPicked] = useState(null);
  const [sending, setSending] = useState(false);
  const [sentNote, setSentNote] = useState(null);
  const close = useRef(null);
  const key = ticket.code || ticket.number;

  useEffect(() => {
    api.get(`/events/${event}/tickets/${key}/sms`).then(setData).catch((err) => setError(`${err.message || err}`));
  }, [event, key]);

  // Countries this server can send to; the form offers a choice only when there is more than one.
  const countries = data?.countries?.length ? data.countries : ["257"];
  // The country of the ticket's own number, else the one picked, else the first one.
  const code = picked ?? countryOf(data?.to, countries) ?? countries[0];

  function typed(value) {
    setOther(value);
    // A full number with + or 00 (or another country's code in front) moves the choice to its country.
    const read = readNumber(value, code, countries);
    if (read.code && read.code !== code) setPicked(read.code);
  }

  async function resend(e) {
    e.preventDefault();
    setError(null);
    setSentNote(null);
    const read = readNumber(other, code, countries);
    if (other.trim()) {
      if (!read.code) return setError(`There is no SMS route for that country. Available: ${countries.map((c) => `+${c} ${countryName(c)}`).join(", ")}.`);
      if (!isMobileIn(read.code, read.local)) return setError(`Enter the phone number after +${read.code}: ${countryHint(read.code)}.`);
    }
    if (!other.trim() && !data.to) return setError("This ticket has no phone number. Enter one to send the SMS to.");
    setSending(true);
    try {
      const res = await api.post(`/events/${event}/tickets/${key}/sms`, other.trim() ? { phone: `${read.code}${read.local}` } : {});
      setData(res);
      setOther("");
      setPicked(null);
      setSentNote(res.sent ? `SMS sent to ${res.to}.` : `Saved ${res.to}, but there is no SMS route for that country, so nothing was sent.`);
      onResent?.();
    } catch (err) {
      setError(`${err.message || err}`);
    } finally {
      setSending(false);
    }
  }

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

            <form onSubmit={resend} aria-label="Send the SMS again" className="space-y-2 rounded-[var(--radius-control)] ring-1 ring-mist p-3">
              <label htmlFor="resend-tel" className="label !mb-0">Send it again</label>
              <div className="relative">
                {countries.length > 1 ? (
                  <select aria-label="Country" className="absolute inset-y-0 left-0 w-[5.75rem] rounded-l-[var(--radius-control)] border-0 bg-transparent pl-3 pr-1 text-sm text-ink-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-brand" value={code} onChange={(e) => setPicked(e.target.value)} disabled={sending || data.resends >= 5}>
                    {countries.map((c) => <option key={c} value={c} title={countryName(c)}>{`+${c} ${countryIso(c)}`.trim()}</option>)}
                  </select>
                ) : (
                  <span className="absolute inset-y-0 left-3 flex items-center text-sm text-ink-soft">+{code}</span>
                )}
                <input id="resend-tel" type="tel" inputMode="numeric" className={countries.length > 1 ? "input pl-[6.25rem]" : "input pl-14"} placeholder={data.to ? "Same number, or type another" : countryExample(code)} value={other} onChange={(e) => typed(e.target.value)} autoComplete="off" disabled={sending || data.resends >= 5} />
              </div>
              <p className="text-xs text-ink-soft">
                {data.to ? `Leave it empty to send to ${data.to}. A number typed here replaces it for this ticket.` : "Type the number to send it to."}
                {countries.length > 1 && " Another country: pick it, or type the number with + and its code."}
                {data.resends > 0 && ` Sent again ${data.resends} of 5 times.`}
              </p>
              {sentNote && <div role="status" className="notice-ok">{sentNote}</div>}
              <button type="submit" className="btn-secondary btn-sm" disabled={sending || data.resends >= 5}>
                {sending ? "Sending..." : other.trim() ? "Send to this number" : "Send SMS again"}
              </button>
            </form>
          </>
        )}
        {!data && !error && <div className="text-sm text-ink-soft">Building the message...</div>}
      </div>
    </div>
  );
}
