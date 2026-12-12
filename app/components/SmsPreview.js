"use client";
import { useEffect, useRef, useState } from "react";
import Modal from "./Modal";
import { useConfirm } from "./Confirm";
import useUser from "../hooks/useUser";
import { may } from "../lib/rights";
import { api } from "../lib/api";
import { validEmail } from "../lib/email";
import PhoneField from "./PhoneField";
import { countryHint, countryOf, isMobileIn, noRoute, readNumber } from "../lib/phone";
import { msg } from "../lib/i18n/core";
import { useT } from "../lib/i18n/client";

const STATUS = {
  sent: msg("Sent to the buyer when the ticket was issued."),
  unrouted: msg("Not sent: there is no SMS route for this country's numbers."),
  none: msg("Not sent: no phone number was given for this ticket."),
};

/** The network's reasons that need explaining; any other is shown as it comes. */
const WHY = {
  UserInBlackList: msg("the number has blocked these messages"),
  UserInBlacklist: msg("the number has blocked these messages"),
  AbsentSubscriber: msg("the phone was off or out of coverage"),
  UserIsInactive: msg("the number is not active"),
  NotNetworkSubscriber: msg("the number is not on that network"),
  UserDoesNotExist: msg("the number does not exist"),
  DeliveryFailure: msg("the network gave no particular reason"),
  RejectedByGateway: msg("the network refused the message"),
  InsufficientBalance: msg("the SMS account has no money left"),
  InsufficientCredit: msg("the SMS account has no money left"),
  InvalidPhoneNumber: msg("the number is not valid"),
  InvalidSenderId: msg("the sender name is not approved"),
  NO_FUNDS: msg("the SMS account has no money left"),
  UNSUBSCRIBED: msg("the number has blocked these messages"),
};

const explain = (t, code) => (WHY[code] ? `${t(WHY[code])} (${code})` : t(String(code)));
const shortDate = (t, value) => (value ? t.date(value, "D MMM, HH:mm") : "");

/** What became of the ticket's latest SMS, in a line. */
function deliveryLine(t, delivery, reports) {
  const when = shortDate(t, delivery.at);
  const to = delivery.to || "";
  const code = delivery.reason || (delivery.status === "AbsentSubscriber" ? delivery.status : "");
  const why = code ? explain(t, code) : t("no reason was given");
  if (delivery.state === "delivered") return when ? t("Delivered to {to} on {date}.", { to, date: when }) : t("Delivered to {to}.", { to });
  if (delivery.state === "failed") return t("Not delivered to {to}: {reason}.", { to, reason: why });
  if (delivery.state === "refused") return t("Not sent to {to}: {reason}.", { to, reason: why });
  if (reports) return t("Handed to the SMS service for {to}. Waiting for the delivery report.", { to });
  return when ? t("Handed to the SMS service for {to} on {date}.", { to, date: when }) : t("Handed to the SMS service for {to}.", { to });
}

/** What happened to the ticket's email, in a line. */
function emailLine(t, email) {
  const when = shortDate(t, email.sentAt);
  const to = email.to;
  if (!email.configured) return t("Email is not set up on this server, so no emails are sent.");
  if (email.status === "sent") return when ? t("Sent to {to} on {date}.", { to, date: when }) : t("Sent to {to}.", { to });
  if (email.status === "queued") return email.error ? t("Could not send to {to} yet ({error}). It will try again.", { to, error: t(email.error) }) : t("Waiting to be sent to {to}.", { to });
  if (email.status === "failed") {
    const failed = t("Not delivered to {to}: {reason}.", { to, reason: email.error ? t(email.error) : t("the mail server refused it") });
    return email.permanent ? `${failed} ${t("That address cannot receive email, so check it and send again.")}` : failed;
  }
  return to ? t("Not sent yet. The buyer gave {to}.", { to }) : t("Not sent: the buyer gave no email address.");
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
 */
export default function SmsPreview({ event, ticket, onClose, onResent }) {
  const t = useT();
  const resends = may(useUser(), "attendees.manage") && ticket.status !== "reversed";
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
  const [ask, asking] = useConfirm();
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
      if (!read.code) return setError(noRoute(t, countries));
      if (!isMobileIn(read.code, read.local)) return setError(t("Enter the phone number after +{code}: {hint}.", { code: read.code, hint: t(countryHint(read.code)) }));
    }
    if (!other.trim() && !data.to) return setError(t("This ticket has no phone number. Enter one to send the SMS to."));
    const digits = (value) => String(value || "").replace(/\D/g, "");
    const target = other.trim() ? `${read.code}${read.local}` : digits(data.to);
    const elsewhere = target !== digits(data.to);
    const sure = await ask({
      title: t("Send this ticket by SMS to +{phone}?", { phone: target }),
      text: elsewhere
        ? [data.to && t("This number replaces {previous} for the ticket.", { previous: data.to }), t("Whoever gets the message can use the ticket.")].filter(Boolean).join(" ")
        : t("The same message goes to the same number again."),
      action: t("Send SMS"),
    });
    if (sure === null) return;
    setSending(true);
    try {
      const res = await api.post(`/events/${event}/tickets/${key}/sms`, other.trim() ? { phone: `${read.code}${read.local}` } : {});
      // The answer to a resend carries no delivery result yet: it is fetched in a moment.
      looks.current = 0;
      setData((d) => ({ ...res, email: d?.email }));
      setOther("");
      setPicked(null);
      setSentNote(
        res.sent ? { ok: true, text: t("SMS sent to {to}.", { to: res.to }) }
          : res.reason ? { ok: false, text: t("Not sent to {to}: {reason}.", { to: res.to, reason: explain(t, res.reason) }) }
          : { ok: false, text: t("Saved {to}, but there is no SMS route for that country, so nothing was sent.", { to: res.to }) }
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
    if (typed && !validEmail(typed)) return setMailError(t("That email address does not look right."));
    if (!typed && !data.email?.to) return setMailError(t("This ticket has no email address. Enter one to send it to."));
    const target = typed ? validEmail(typed) : data.email.to;
    const sure = await ask({
      title: t("Email this ticket to {email}?", { email: target }),
      text: target !== data.email.to
        ? [data.email.to && t("This address replaces {previous} for the ticket.", { previous: data.email.to }), t("Whoever gets the email can use the ticket.")].filter(Boolean).join(" ")
        : t("The same email goes to the same address again."),
      action: t("Send email"),
    });
    if (sure === null) return;
    setMailBusy(true);
    try {
      const res = await api.post(`/events/${event}/tickets/${key}/email`, typed ? { email: validEmail(typed) } : {});
      setData((d) => ({ ...d, email: res }));
      setMailTo("");
      setMailNote(t("Email queued for {to}. It usually arrives within a minute.", { to: res.to }));
      onResent?.();
    } catch (err) {
      setMailError(`${err.message || err}`);
    } finally {
      setMailBusy(false);
    }
  }

  return (
    <>
      <Modal title={t("Ticket delivery")} subtitle={data ? `${t("Ticket {reference}", { reference: data.ticket })}${data.package ? ` · ${data.package}` : ""}` : t("Loading...")} onClose={onClose}>
        {error && <div role="alert" className="notice-bad">{error}</div>}
        {ticket.status === "reversed" && <div className="notice-bad">{ticket.complimentary ? t("This ticket is cancelled. It cannot be sent again.") : t("This ticket is cancelled: its payment was reversed. It cannot be sent again.")}</div>}

        {data && (
          <>
            <div className="space-y-1.5">
              <div className="text-xs text-ink-soft">{data.to ? t("To {to}", { to: <span className="tabular-nums text-ink">{data.to}</span> }) : t("To no phone number")}</div>
              <Bubble text={data.text} link={data.link} />
              <div className="text-xs text-ink-soft tabular-nums">
                {t("{used} of {limit} characters", { used: data.characters, limit: data.perMessage })} · {t("{count} SMS", { count: data.messages })}
                {data.unicode && ` · ${t("has special characters, so each SMS holds fewer")}`}
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-[var(--radius-control)] bg-brand-soft p-3">
              {data.qrCode && <img src={data.qrCode} alt={t("The ticket's QR code")} className="size-24 rounded bg-white p-1 shrink-0" />}
              <p className="text-sm">
                {t("The link opens this ticket with its QR code. Every ticket has its own link.")}
                <a href={`/t/${key}`} target="_blank" rel="noreferrer" className="link block mt-1">{t("Open the ticket page")}</a>
              </p>
            </div>

            {data.delivery && data.status === "sent" ? (
              <p className={`text-xs ${data.delivery.state === "delivered" ? "text-ok" : data.delivery.state === "waiting" ? "text-ink-soft" : "text-bad"}`}>{deliveryLine(t, data.delivery, data.reports)}</p>
            ) : (
              <p className={`text-xs ${data.status === "sent" ? "text-ink-soft" : "text-warn"}`}>{t(STATUS[data.status] || STATUS.sent)}</p>
            )}

            {resends && <form onSubmit={resend} aria-label={t("Send the SMS again")} className="space-y-2 rounded-[var(--radius-control)] ring-1 ring-mist p-3">
              <label htmlFor="resend-tel" className="label !mb-0">{t("Send it again")}</label>
              <PhoneField
                id="resend-tel"
                phone={{ countries, code, value: other, setCode: setPicked, type: typed }}
                placeholder={data.to ? t("Same number, or type another") : undefined}
                disabled={sending || data.resends >= 5}
              />
              <p className="text-xs text-ink-soft">
                {data.to ? t("Leave it empty to send to {to}. A number typed here replaces it for this ticket.", { to: data.to }) : t("Type the number to send it to.")}
                {countries.length > 1 && ` ${t("Another country: pick it, or type the number with + and its code.")}`}
                {data.resends > 0 && ` ${t("Sent again {count} of {limit} times.", { count: data.resends, limit: 5 })}`}
              </p>
              {sentNote && !(sentNote.ok && data.delivery?.state === "failed") && <div role={sentNote.ok ? "status" : "alert"} className={sentNote.ok ? "notice-ok" : "notice-bad"}>{sentNote.text}</div>}
              <button type="submit" className="btn-secondary btn-sm" disabled={sending || data.resends >= 5}>
                {sending ? t("Sending...") : other.trim() ? t("Send to this number") : t("Send SMS again")}
              </button>
            </form>}

            {data.email && (
              <form onSubmit={resendEmail} aria-label={t("Send the email again")} className="space-y-2 rounded-[var(--radius-control)] ring-1 ring-mist p-3">
                <label htmlFor="resend-mail" className="label !mb-0">{t("Email")}</label>
                <p className={`text-xs ${data.email.status === "failed" ? "text-bad" : data.email.status === "sent" ? "text-ink-soft" : "text-warn"}`}>{emailLine(t, data.email)}</p>
                {resends && data.email.configured && (
                  <>
                    <input id="resend-mail" type="email" className="input" placeholder={data.email.to ? t("Same address, or type another") : t("Type the email address")} value={mailTo} onChange={(e) => setMailTo(e.target.value)} autoComplete="off" disabled={mailBusy || data.email.resends >= data.email.maxResends} />
                    <p className="text-xs text-ink-soft">
                      {data.email.to ? t("Leave it empty to send to {to}. An address typed here replaces it for this ticket.", { to: data.email.to }) : t("The email has this ticket's QR code and link.")}
                      {data.email.resends > 0 && ` ${t("Sent again {count} of {limit} times.", { count: data.email.resends, limit: data.email.maxResends })}`}
                    </p>
                    {mailNote && <div role="status" className="notice-ok">{mailNote}</div>}
                    {mailError && <div role="alert" className="notice-bad">{mailError}</div>}
                    <button type="submit" className="btn-secondary btn-sm" disabled={mailBusy || data.email.resends >= data.email.maxResends}>
                      {mailBusy ? t("Sending...") : mailTo.trim() ? t("Send to this address") : t("Send email again")}
                    </button>
                  </>
                )}
              </form>
            )}
          </>
        )}
        {!data && !error && <div className="text-sm text-ink-soft">{t("Building the message...")}</div>}
      </Modal>
      {asking}
    </>
  );
}
