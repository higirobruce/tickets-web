"use client";
import { useEffect, useState } from "react";
import { API_URL, api, reach } from "@/app/lib/api";
import { useT } from "../lib/i18n/client";
import { authHeaders, readError } from "@/app/lib/session";
import PhoneField from "./PhoneField";
import EmailField from "./EmailField";
import { validEmail } from "@/app/lib/email";
import { useConfirm } from "./Confirm";
import useUser from "../hooks/useUser";
import { may } from "../lib/rights";
import useCountries from "@/app/hooks/useCountries";
import usePhoneInput from "@/app/hooks/usePhoneInput";
import { ticketRef } from "@/app/lib/tickets";

const priceOf = (t, pkg) => `${t.num(pkg.price)} ${pkg.currency || "BIF"}`;

/** Free tickets for guests, press and sponsors. `onIssued` is given what to tell the person once they are made. */
export function ComplimentaryTickets({ event, onIssued }) {
  const t = useT();
  const packages = event.packages || [];
  const [comp, setComp] = useState({ packageId: packages[0]?._id || "", quantity: 1, note: "" });
  const phone = usePhoneInput(useCountries());
  const [email, setEmail] = useState("");
  const [mails, setMails] = useState(true); // false once the server says it cannot send email
  const [compState, setCompState] = useState({ busy: false, error: null });
  const [ask, asking] = useConfirm();
  const chosen = packages.find((p) => p._id === comp.packageId);

  useEffect(() => {
    api.get("/selling").then((res) => setMails(res?.email !== false)).catch(() => {});
  }, []);

  async function issueComplimentary(e) {
    e.preventDefault();
    const address = validEmail(email);
    if (!address) return setCompState({ busy: false, error: t("Enter an email address: the tickets are sent to it.") });
    const wrong = phone.problem();
    if (wrong) return setCompState({ busy: false, error: wrong });
    const number = phone.value.trim() ? phone.read() : null;
    const to = number ? `${number.code}${number.local}` : undefined;
    const quantity = Math.max(1, Math.min(50, Math.floor(Number(comp.quantity)) || 1));
    const name = comp.note.trim();
    const sure = await ask({
      title: t.n(quantity, "Issue {count} free {package} ticket?", "Issue {count} free {package} tickets?", { package: packages.find((p) => p._id === comp.packageId)?.title }),
      text: [
        name && t("Name on the ticket: {name}.", { name }),
        !mails ? t("Email is not set up on this server yet, so no email is sent.") : quantity === 1 ? t("Emailed to {email}.", { email: address }) : t("Emailed to {email}, one email for each.", { email: address }),
        to ? t("Sent by SMS to +{phone}.", { phone: to }) : t("No phone number, so no SMS is sent."),
        quantity === 1 ? t("It takes a place in the package and cannot be removed afterwards.") : t("They take places in the package and cannot be removed afterwards."),
      ].filter(Boolean).join(" "),
      action: t.n(quantity, "Issue {count} ticket", "Issue {count} tickets"),
    });
    if (sure === null) return;
    setCompState({ busy: true, error: null });
    try {
      const tickets = await api.post(`/events/${event._id}/complimentary`, { packageId: comp.packageId, quantity, email: address, phone: to, note: name || undefined });
      const made = t.n(tickets.length, "Issued {count} ticket: {references}.", "Issued {count} tickets: {references}.", { references: tickets.map(ticketRef).join(", ") });
      onIssued(mails ? `${made} ${t("Emailed to {email}.", { email: address })}` : made);
    } catch (err) {
      setCompState({ busy: false, error: `${err.message || err}` });
    }
  }

  return (
    <>
    <form onSubmit={issueComplimentary} className="card p-5 space-y-3 max-w-xl">
      <h2 className="text-base">{t("Complimentary tickets")}</h2>
      <p className="text-xs text-ink-soft">{t("For guests, press and sponsors. They count against capacity but not revenue.")}</p>
      {packages.length === 0 ? (
        <p className="notice-warn">{t("Add a ticket package to this event first.")}</p>
      ) : (
        <>
          <div className="grid grid-cols-[1fr_72px] gap-2">
            <select aria-label={t("Package")} className="input" value={comp.packageId} onChange={(e) => setComp({ ...comp, packageId: e.target.value })}>
              {packages.map((p) => <option key={p._id} value={p._id}>{`${p.title} · ${priceOf(t, p)}`}</option>)}
            </select>
            <input aria-label={t("Quantity")} type="number" min="1" max="50" className="input" value={comp.quantity} onChange={(e) => setComp({ ...comp, quantity: e.target.value })} />
          </div>
          {/* Under the list too: on a phone the closed list is too narrow for a long name and its price. */}
          {chosen && <p className="text-xs text-ink-soft">{t("Price: {price} each, given free.", { price: <span className="font-semibold tabular-nums">{priceOf(t, chosen)}</span> })}</p>}
          <EmailField id="comp-email" label={t("Email for the tickets")} autoComplete="off" required value={email} onChange={setEmail} />
          <PhoneField ariaLabel={t("Phone to send the tickets to")} phone={phone} placeholder={t("Phone, optional")} />
          <input aria-label={t("Name on the ticket")} className="input" placeholder={t("Name on the ticket, e.g. BANCOBU (optional)")} maxLength={60} value={comp.note} onChange={(e) => setComp({ ...comp, note: e.target.value })} />
          {compState.error && <div className="notice-bad">{compState.error}</div>}
          <button type="submit" className="btn-secondary btn-sm" disabled={compState.busy || !comp.packageId}>{compState.busy ? t("Issuing...") : t("Issue tickets")}</button>
        </>
      )}
    </form>
    {asking}
    </>
  );
}

/** One SMS to everyone who bought a ticket. */
export function MessageHolders({ event }) {
  const t = useT();
  const [message, setMessage] = useState("");
  const [sendState, setSendState] = useState({ busy: false, error: null, done: null });
  const [ask, asking] = useConfirm();

  async function broadcast(e) {
    e.preventDefault();
    if ((await ask({ title: t("Send this SMS to every ticket holder?"), text: t("Every phone that bought a ticket for {title} gets it. It cannot be taken back.", { title: event.title }), action: t("Send SMS") })) === null) return;
    setSendState({ busy: true, error: null, done: null });
    try {
      const res = await api.post(`/events/${event._id}/broadcast`, { message });
      setSendState({ busy: false, error: null, done: t.n(res.recipients, "Sent to {count} phone", "Sent to {count} phones") });
      setMessage("");
    } catch (err) {
      setSendState({ busy: false, error: `${err.message || err}`, done: null });
    }
  }

  return (
    <form onSubmit={broadcast} className="card p-5 space-y-3 max-w-xl">
      <h2 className="text-base">{t("Message ticket holders")}</h2>
      <p className="text-xs text-ink-soft">{t("One SMS to every phone that bought a ticket, prefixed with the event name.")}</p>
      <textarea aria-label={t("Message")} className="input min-h-24" maxLength={320} placeholder={t("Doors open at 17:00. Bring your QR code.")} value={message} onChange={(e) => setMessage(e.target.value)} />
      <div className="text-xs text-ink-soft text-right">{message.length}/320</div>
      {sendState.error && <div className="notice-bad">{sendState.error}</div>}
      {sendState.done && <div className="notice-ok">{sendState.done}</div>}
      <button type="submit" className="btn-secondary btn-sm" disabled={sendState.busy || !message.trim()}>{sendState.busy ? t("Sending...") : t("Send SMS")}</button>
      {asking}
    </form>
  );
}

/** Every ticket of the event as a spreadsheet. */
export function AttendeeDownload({ event }) {
  const t = useT();
  const money = may(useUser(), "revenue");
  const [downloadError, setDownloadError] = useState(null);

  async function download() {
    setDownloadError(null);
    try {
      const res = await reach(`${API_URL}/events/${event._id}/attendees.csv`, { headers: authHeaders() });
      if (!res.ok) throw Error(await readError(res, t("Could not download the list")));
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = t("{title}-attendees.csv", { title: event.title });
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setDownloadError(`${err.message || err}`);
    }
  }

  return (
    <div className="card px-5 py-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-ink-soft">{money ? t("Every ticket with phone, buyer, amount and check-in time, as a spreadsheet.") : t("Every ticket with phone, buyer and check-in time, as a spreadsheet.")}</p>
      <button type="button" onClick={download} className="btn-ghost btn-sm">{t("Download CSV")}</button>
      {downloadError && <div role="alert" className="notice-bad w-full">{downloadError}</div>}
    </div>
  );
}
