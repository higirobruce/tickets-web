"use client";
import { useEffect, useRef, useState } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { api } from "../lib/api";
import { validEmail } from "../lib/email";
import PhoneField from "./PhoneField";
import { countryHint, countryName, countryOf, isMobileIn, readNumber } from "../lib/phone";

const STATUS = {
  sent: "Sent to the buyer when the ticket was issued.",
  unrouted: "Not sent: there is no SMS route for this country's numbers.",
  none: "Not sent: no phone number was given for this ticket.",
};

/** The network's reasons that need explaining; any other is shown as it comes. */
const WHY = {
  UserInBlackList: "the number has blocked these messages",
  UserInBlacklist: "the number has blocked these messages",
  AbsentSubscriber: "the phone was off or out of coverage",
  UserIsInactive: "the number is not active",
  NotNetworkSubscriber: "the number is not on that network",
  UserDoesNotExist: "the number does not exist",
  DeliveryFailure: "the network gave no particular reason",
  RejectedByGateway: "the network refused the message",
  InsufficientBalance: "the SMS account has no money left",
  InsufficientCredit: "the SMS account has no money left",
  InvalidPhoneNumber: "the number is not valid",
  InvalidSenderId: "the sender name is not approved",
  NO_FUNDS: "the SMS account has no money left",
  UNSUBSCRIBED: "the number has blocked these messages",
};

const explain = (code) => (WHY[code] ? `${WHY[code]} (${code})` : code);

/** What became of the ticket's latest SMS, in a line. */
function deliveryLine(delivery, reports) {
  const when = delivery.at ? new Date(delivery.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  const to = delivery.to ? ` to ${delivery.to}` : "";
  const code = delivery.reason || (delivery.status === "AbsentSubscriber" ? delivery.status : "");
  const why = code ? `: ${explain(code)}` : ". No reason was given";
  if (delivery.state === "delivered") return `Delivered${to}${when ? ` on ${when}` : ""}.`;
  if (delivery.state === "failed") return `Not delivered${to}${why}.`;
  if (delivery.state === "refused") return `Not sent${to}${why}.`;
  return reports ? `Handed to the SMS service${to}. Waiting for the delivery report.` : `Handed to the SMS service${to}${when ? ` on ${when}` : ""}.`;
}

/** What happened to the ticket's email, in a line. */
function emailLine(email) {
  const when = email.sentAt ? new Date(email.sentAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  if (!email.configured) return "Email is not set up on this server, so no emails are sent.";
  if (email.status === "sent") return `Sent to ${email.to}${when ? ` on ${when}` : ""}.`;
  if (email.status === "queued") return email.error ? `Could not send to ${email.to} yet (${email.error}). It will try again.` : `Waiting to be sent to ${email.to}.`;
  if (email.status === "failed") return `Not delivered to ${email.to}: ${email.error || "the mail server refused it"}.${email.permanent ? " That address cannot receive email, so check it and send again." : ""}`;
  return email.to ? `Not sent yet. The buyer gave ${email.to}.` : "Not sent: the buyer gave no email address.";
}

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
  const [mailTo, setMailTo] = useState("");
  const [mailBusy, setMailBusy] = useState(false);
  const [mailNote, setMailNote] = useState(null);
  const [mailError, setMailError] = useState(null);
  const close = useRef(null);
  const key = ticket.code || ticket.number;

  useEffect(() => {
    api.get(`/events/${event}/tickets/${key}/sms`).then(setData).catch((err) => setError(`${err.message || err}`));
  }, [event, key]);

  // What is still on its way (a queued email, an SMS awaiting its report, an SMS just sent again) is looked at again
  // every few seconds for about half a minute, so the lines say how it ended.
  const waiting = Boolean(data) && (data.email?.status === "queued" || data.delivery === undefined || (data.reports && data.delivery?.state === "waiting"));
  const looks = useRef(0);
  useEffect(() => {
    if (!waiting) { looks.current = 0; return; }
    if (looks.current >= 12) return;
    const timer = setTimeout(() => {
      looks.current += 1;
      api.get(`/events/${event}/tickets/${key}/sms`).then((fresh) => setData((d) => (d ? { ...d, email: fresh.email, delivery: fresh.delivery, reports: fresh.reports } : d))).catch(() => {});
    }, 2500);
    return () => clearTimeout(timer);
  }, [waiting, data?.email, data?.delivery, event, key]);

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
      // The answer to a resend carries no delivery result yet: it is fetched in a moment.
      looks.current = 0;
      setData((d) => ({ ...res, email: d?.email }));
      setOther("");
      setPicked(null);
      setSentNote(
        res.sent ? { ok: true, text: `SMS sent to ${res.to}.` }
          : res.reason ? { ok: false, text: `Not sent to ${res.to}: ${explain(res.reason)}.` }
          : { ok: false, text: `Saved ${res.to}, but there is no SMS route for that country, so nothing was sent.` }
      );
      onResent?.();
    } catch (err) {
      setError(`${err.message || err}`);
    } finally {
      setSending(false);
    }
  }

  async function resendEmail(e) {
    e.preventDefault();
    setMailError(null);
    setMailNote(null);
    const typed = mailTo.trim();
    if (typed && !validEmail(typed)) return setMailError("That email address does not look right.");
    if (!typed && !data.email?.to) return setMailError("This ticket has no email address. Enter one to send it to.");
    setMailBusy(true);
    try {
      const res = await api.post(`/events/${event}/tickets/${key}/email`, typed ? { email: validEmail(typed) } : {});
      setData((d) => ({ ...d, email: res }));
      setMailTo("");
      setMailNote(`Email queued for ${res.to}. It usually arrives within a minute.`);
      onResent?.();
    } catch (err) {
      setMailError(`${err.message || err}`);
    } finally {
      setMailBusy(false);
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
            <h2 id="sms-title" className="font-display font-medium text-lg">Ticket delivery</h2>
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

            {data.delivery && data.status === "sent" ? (
              <p className={`text-xs ${data.delivery.state === "delivered" ? "text-ok" : data.delivery.state === "waiting" ? "text-ink-soft" : "text-bad"}`}>{deliveryLine(data.delivery, data.reports)}</p>
            ) : (
              <p className={`text-xs ${data.status === "sent" ? "text-ink-soft" : "text-warn"}`}>{STATUS[data.status] || STATUS.sent}</p>
            )}

            <form onSubmit={resend} aria-label="Send the SMS again" className="space-y-2 rounded-[var(--radius-control)] ring-1 ring-mist p-3">
              <label htmlFor="resend-tel" className="label !mb-0">Send it again</label>
              <PhoneField
                id="resend-tel"
                phone={{ countries, code, value: other, setCode: setPicked, type: typed }}
                placeholder={data.to ? "Same number, or type another" : undefined}
                disabled={sending || data.resends >= 5}
              />
              <p className="text-xs text-ink-soft">
                {data.to ? `Leave it empty to send to ${data.to}. A number typed here replaces it for this ticket.` : "Type the number to send it to."}
                {countries.length > 1 && " Another country: pick it, or type the number with + and its code."}
                {data.resends > 0 && ` Sent again ${data.resends} of 5 times.`}
              </p>
              {sentNote && !(sentNote.ok && data.delivery?.state === "failed") && <div role={sentNote.ok ? "status" : "alert"} className={sentNote.ok ? "notice-ok" : "notice-bad"}>{sentNote.text}</div>}
              <button type="submit" className="btn-secondary btn-sm" disabled={sending || data.resends >= 5}>
                {sending ? "Sending..." : other.trim() ? "Send to this number" : "Send SMS again"}
              </button>
            </form>

            {data.email && (
              <form onSubmit={resendEmail} aria-label="Send the email again" className="space-y-2 rounded-[var(--radius-control)] ring-1 ring-mist p-3">
                <label htmlFor="resend-mail" className="label !mb-0">Email</label>
                <p className={`text-xs ${data.email.status === "failed" ? "text-bad" : data.email.status === "sent" ? "text-ink-soft" : "text-warn"}`}>{emailLine(data.email)}</p>
                {data.email.configured && (
                  <>
                    <input id="resend-mail" type="email" className="input" placeholder={data.email.to ? "Same address, or type another" : "Type the email address"} value={mailTo} onChange={(e) => setMailTo(e.target.value)} autoComplete="off" disabled={mailBusy || data.email.resends >= data.email.maxResends} />
                    <p className="text-xs text-ink-soft">
                      {data.email.to ? `Leave it empty to send to ${data.email.to}. An address typed here replaces it for this ticket.` : "The email has this ticket's QR code and link."}
                      {data.email.resends > 0 && ` Sent again ${data.email.resends} of ${data.email.maxResends} times.`}
                    </p>
                    {mailNote && <div role="status" className="notice-ok">{mailNote}</div>}
                    {mailError && <div role="alert" className="notice-bad">{mailError}</div>}
                    <button type="submit" className="btn-secondary btn-sm" disabled={mailBusy || data.email.resends >= data.email.maxResends}>
                      {mailBusy ? "Sending..." : mailTo.trim() ? "Send to this address" : "Send email again"}
                    </button>
                  </>
                )}
              </form>
            )}
          </>
        )}
        {!data && !error && <div className="text-sm text-ink-soft">Building the message...</div>}
      </div>
    </div>
  );
}
