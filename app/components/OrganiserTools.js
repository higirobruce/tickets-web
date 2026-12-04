"use client";
import { useEffect, useState } from "react";
import { API_URL, api } from "@/app/lib/api";
import { authHeaders, readError } from "@/app/lib/session";
import PhoneField from "./PhoneField";
import EmailField from "./EmailField";
import { validEmail } from "@/app/lib/email";
import { useConfirm } from "./Confirm";
import useCountries from "@/app/hooks/useCountries";
import usePhoneInput from "@/app/hooks/usePhoneInput";
import { ticketRef } from "@/app/lib/tickets";

const priceOf = (pkg) => `${pkg.price?.toLocaleString()} ${pkg.currency || "BIF"}`;

/** Free tickets for guests, press and sponsors. */
export function ComplimentaryTickets({ event, onChanged }) {
  const packages = event.packages || [];
  const [comp, setComp] = useState({ packageId: packages[0]?._id || "", quantity: 1, note: "" });
  const phone = usePhoneInput(useCountries());
  const [email, setEmail] = useState("");
  const [mails, setMails] = useState(true); // false once the server says it cannot send email
  const [compState, setCompState] = useState({ busy: false, error: null, done: null });
  const [ask, asking] = useConfirm();
  const chosen = packages.find((p) => p._id === comp.packageId);

  useEffect(() => {
    api.get("/selling").then((res) => setMails(res?.email !== false)).catch(() => {});
  }, []);

  async function issueComplimentary(e) {
    e.preventDefault();
    const address = validEmail(email);
    if (!address) return setCompState({ busy: false, error: "Enter an email address: the tickets are sent to it.", done: null });
    const wrong = phone.problem();
    if (wrong) return setCompState({ busy: false, error: wrong, done: null });
    const number = phone.value.trim() ? phone.read() : null;
    const to = number ? `${number.code}${number.local}` : undefined;
    const quantity = Math.max(1, Math.min(50, Math.floor(Number(comp.quantity)) || 1));
    const name = comp.note.trim();
    const many = quantity === 1 ? "1 ticket" : `${quantity} tickets`;
    const sure = await ask({
      title: `Issue ${quantity} free ${packages.find((p) => p._id === comp.packageId)?.title} ${quantity === 1 ? "ticket" : "tickets"}?`,
      text: [
        name && `Name on the ticket: ${name}.`,
        mails ? `Emailed to ${address}${quantity === 1 ? "" : ", one email for each"}.` : "Email is not set up on this server yet, so no email is sent.",
        to ? `Sent by SMS to +${to}.` : "No phone number, so no SMS is sent.",
        `${quantity === 1 ? "It takes a place" : "They take places"} in the package and cannot be removed afterwards.`,
      ].filter(Boolean).join(" "),
      action: `Issue ${many}`,
    });
    if (sure === null) return;
    setCompState({ busy: true, error: null, done: null });
    try {
      const tickets = await api.post(`/events/${event._id}/complimentary`, { packageId: comp.packageId, quantity, email: address, phone: to, note: name || undefined });
      setCompState({ busy: false, error: null, done: `Issued ${tickets.length} ticket${tickets.length === 1 ? "" : "s"}: ${tickets.map(ticketRef).join(", ")}.${mails ? ` Emailed to ${address}.` : ""}` });
      setComp({ ...comp, quantity: 1, note: "" });
      setEmail("");
      phone.reset();
      onChanged?.();
    } catch (err) {
      setCompState({ busy: false, error: `${err.message || err}`, done: null });
    }
  }

  return (
    <>
    <form onSubmit={issueComplimentary} className="card p-5 space-y-3 max-w-xl">
      <h2 className="text-base">Complimentary tickets</h2>
      <p className="text-xs text-ink-soft">For guests, press and sponsors. They count against capacity but not revenue.</p>
      {packages.length === 0 ? (
        <p className="notice-warn">Add a ticket package to this event first.</p>
      ) : (
        <>
          <div className="grid grid-cols-[1fr_72px] gap-2">
            <select aria-label="Package" className="input" value={comp.packageId} onChange={(e) => setComp({ ...comp, packageId: e.target.value })}>
              {packages.map((p) => <option key={p._id} value={p._id}>{`${p.title} · ${priceOf(p)}`}</option>)}
            </select>
            <input aria-label="Quantity" type="number" min="1" max="50" className="input" value={comp.quantity} onChange={(e) => setComp({ ...comp, quantity: e.target.value })} />
          </div>
          {/* Under the list too: on a phone the closed list is too narrow for a long name and its price. */}
          {chosen && <p className="text-xs text-ink-soft">Price: <span className="font-semibold tabular-nums">{priceOf(chosen)}</span> each, given free.</p>}
          <EmailField id="comp-email" label="Email for the tickets" autoComplete="off" required value={email} onChange={setEmail} />
          <PhoneField ariaLabel="Phone to send the tickets to" phone={phone} placeholder="Phone, optional" />
          <input aria-label="Name on the ticket" className="input" placeholder="Name on the ticket, e.g. BANCOBU (optional)" maxLength={60} value={comp.note} onChange={(e) => setComp({ ...comp, note: e.target.value })} />
          {compState.error && <div className="notice-bad">{compState.error}</div>}
          {compState.done && <div className="notice-ok">{compState.done}</div>}
          <button type="submit" className="btn-secondary btn-sm" disabled={compState.busy || !comp.packageId}>{compState.busy ? "Issuing..." : "Issue tickets"}</button>
        </>
      )}
    </form>
    {asking}
    </>
  );
}

/** One SMS to everyone who bought a ticket. */
export function MessageHolders({ event }) {
  const [message, setMessage] = useState("");
  const [sendState, setSendState] = useState({ busy: false, error: null, done: null });
  const [ask, asking] = useConfirm();

  async function broadcast(e) {
    e.preventDefault();
    if ((await ask({ title: "Send this SMS to every ticket holder?", text: `Every phone that bought a ticket for ${event.title} gets it. It cannot be taken back.`, action: "Send SMS" })) === null) return;
    setSendState({ busy: true, error: null, done: null });
    try {
      const res = await api.post(`/events/${event._id}/broadcast`, { message });
      setSendState({ busy: false, error: null, done: `Sent to ${res.recipients} phone${res.recipients === 1 ? "" : "s"}` });
      setMessage("");
    } catch (err) {
      setSendState({ busy: false, error: `${err.message || err}`, done: null });
    }
  }

  return (
    <form onSubmit={broadcast} className="card p-5 space-y-3 max-w-xl">
      <h2 className="text-base">Message ticket holders</h2>
      <p className="text-xs text-ink-soft">One SMS to every phone that bought a ticket, prefixed with the event name.</p>
      <textarea aria-label="Message" className="input min-h-24" maxLength={320} placeholder="Doors open at 17:00. Bring your QR code." value={message} onChange={(e) => setMessage(e.target.value)} />
      <div className="text-xs text-ink-soft text-right">{message.length}/320</div>
      {sendState.error && <div className="notice-bad">{sendState.error}</div>}
      {sendState.done && <div className="notice-ok">{sendState.done}</div>}
      <button type="submit" className="btn-secondary btn-sm" disabled={sendState.busy || !message.trim()}>{sendState.busy ? "Sending..." : "Send SMS"}</button>
      {asking}
    </form>
  );
}

/** Every ticket of the event as a spreadsheet. */
export function AttendeeDownload({ event }) {
  const [downloadError, setDownloadError] = useState(null);

  async function download() {
    setDownloadError(null);
    try {
      const res = await fetch(`${API_URL}/events/${event._id}/attendees.csv`, { headers: authHeaders() });
      if (!res.ok) throw Error(await readError(res, "Could not download the list"));
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `${event.title}-attendees.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setDownloadError(`${err.message || err}`);
    }
  }

  return (
    <div className="card px-5 py-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-ink-soft">Every ticket with phone, buyer, amount and check-in time, as a spreadsheet.</p>
      <button type="button" onClick={download} className="btn-ghost btn-sm">Download CSV</button>
      {downloadError && <div role="alert" className="notice-bad w-full">{downloadError}</div>}
    </div>
  );
}
