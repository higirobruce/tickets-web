"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckBadgeIcon, ClockIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { API_URL } from "../lib/api";
import { readError } from "../lib/session";
import { localNumber } from "../lib/phone";
import TicketPhoneField from "./TicketPhoneField";
import EmailField from "./EmailField";
import { validEmail } from "../lib/email";
import useTicketPhone from "../hooks/useTicketPhone";
import { ticketPath, ticketRef } from "../lib/tickets";

const CHECK_EVERY_MS = 20000;
/** Kept on the phone, so the buyer can close the page and come back to see the answer. */
const storageKey = (eventId) => `tikeventz.merchant.${eventId}`;

export function readSubmission(eventId) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(eventId)));
    return saved?.refId ? saved : null;
  } catch {
    return null;
  }
}

function keepSubmission(eventId, submission) {
  try {
    if (submission) localStorage.setItem(storageKey(eventId), JSON.stringify(submission));
    else localStorage.removeItem(storageKey(eventId));
  } catch {}
}

/**
 * Paying to a merchant code: which code, the steps, then the buyer's phone and transaction ID. `onSubmitted`
 * receives what was sent, to show it waiting for an agent.
 */
export function MerchantForm({ event, pkg, quantity, provider, onSubmitted }) {
  const [phone, setPhone] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [state, setState] = useState({ busy: false, error: null });
  const amount = `${(pkg.price * quantity).toLocaleString()} ${pkg.currency || "BIF"}`;
  const { steps } = provider.instructions;
  const merchants = provider.merchants || [];
  const [merchantId, setMerchantId] = useState("");
  // With one code there is nothing to choose.
  const merchant = merchants.length === 1 ? merchants[0] : merchants.find((x) => x._id === merchantId);
  const rule = provider.phone;
  const digits = localNumber(phone, rule.countryCode);
  const ticketPhone = useTicketPhone(rule);

  async function submit(e) {
    e.preventDefault();
    const fail = (error) => setState({ busy: false, error });
    if (!merchant) return fail("Choose the merchant code you paid.");
    if (!new RegExp(rule.pattern).test(digits)) return fail(rule.hint);
    const elsewhere = ticketPhone.problem();
    if (elsewhere) return fail(elsewhere);
    if (transactionId.replace(/\s/g, "").length < 4) return fail("Enter the transaction ID from your payment message.");
    if (email.trim() && !validEmail(email)) return fail("That email address does not look right.");
    setState({ busy: true, error: null });
    try {
      const res = await fetch(`${API_URL}/payments/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: provider.id,
          merchantId: merchant._id,
          eventId: event._id,
          packageId: pkg._id,
          quantity,
          phone: digits,
          ticketPhone: ticketPhone.digits || undefined,
          ticketCountry: ticketPhone.ticketCountry,
          transactionId,
          buyer: { name: name.trim() || undefined, email: validEmail(email) || undefined },
        }),
      });
      if (res.status !== 202) return fail(await readError(res, "Could not send your payment details"));
      const body = await res.json();
      const submission = { refId: body.refId, transactionId: transactionId.replace(/\s/g, "").toUpperCase(), phone: ticketPhone.digits ? `+${ticketPhone.code} ${ticketPhone.digits}` : `+${rule.countryCode} ${digits}`, summary: `${quantity} × ${pkg.title} · ${amount}, to merchant code ${merchant.code} (${merchant.name})` };
      keepSubmission(event._id, submission);
      onSubmitted(submission);
    } catch {
      fail("Could not reach the server. Your details were not confirmed as sent; try again with the same transaction ID.");
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="rounded-[var(--radius-control)] bg-brand-soft p-4 space-y-3">
        {merchants.length > 1 ? (
          <fieldset className="space-y-2">
            <legend className="text-xs text-ink-soft mb-2">Choose the TikMoney merchant code you pay</legend>
            <div className="grid gap-2 p-px max-h-64 overflow-y-auto">
              {merchants.map((x) => (
                <label key={x._id} className="flex items-center gap-3 rounded-[var(--radius-control)] bg-surface px-3 py-2 ring-1 ring-line cursor-pointer has-[:checked]:ring-2 has-[:checked]:ring-brand">
                  <input type="radio" name="merchant" className="accent-brand" checked={merchant?._id === x._id} onChange={() => setMerchantId(x._id)} />
                  <span className="min-w-0">
                    <span className="block font-display font-semibold text-xl tabular-nums break-all">{x.code}</span>
                    <span className="block text-xs text-ink-soft break-words">{x.name}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <div>
            <div className="text-xs text-ink-soft">TikMoney merchant code</div>
            <div className="font-display font-semibold text-3xl tabular-nums break-all select-all">{merchant?.code}</div>
            <div className="text-xs text-ink-soft break-words">{merchant?.name}</div>
          </div>
        )}
        <ol className="list-decimal pl-5 space-y-1 text-sm marker:font-semibold">
          {steps.map((step) => (
            <li key={step}>{step.replaceAll("{code}", merchant?.code || "chosen above").replaceAll("{amount}", amount)}</li>
          ))}
        </ol>
      </div>
      <div>
        <label htmlFor="m-tel" className="label">Phone number you paid from</label>
        <div className="relative">
          <span className="absolute inset-y-0 left-3 flex items-center text-sm text-ink-soft">+{rule.countryCode}</span>
          <input id="m-tel" type="tel" inputMode="numeric" className="input pl-14" placeholder="79xxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        {!ticketPhone.open && <p className="mt-1 text-xs text-ink-soft">Your ticket is sent to this number by SMS.</p>}
      </div>
      <TicketPhoneField ticketPhone={ticketPhone} rule={rule} payerDigits={digits} quantity={quantity} id="m-ticket-tel" />
      <div>
        <label htmlFor="m-txn" className="label">Transaction ID</label>
        <input id="m-txn" className="input" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={60} value={transactionId} onChange={(e) => setTransactionId(e.target.value)} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="m-name" className="label">Name (optional)</label>
          <input id="m-name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </div>
        <EmailField id="m-email" value={email} onChange={setEmail} />
      </div>
      {state.error && <div role="alert" className="notice-bad">{state.error}</div>}
      <button type="submit" className="btn-primary btn-lg w-full !whitespace-normal" disabled={state.busy}>
        {state.busy ? "Sending..." : "I have paid, send for confirmation"}
      </button>
    </form>
  );
}

/** A sent transaction ID, waiting for an agent and then answered. `onClose` forgets it. */
export function MerchantStatus({ event, submission, onClose }) {
  const [answer, setAnswer] = useState({ status: "PENDING" });
  const [checking, setChecking] = useState(false);

  async function check() {
    setChecking(true);
    try {
      const res = await fetch(`${API_URL}/payments/${submission.refId}`);
      if (res.status === 404) return setAnswer({ status: "FAILED", reason: "This payment is no longer known" });
      if (res.ok) setAnswer(await res.json());
    } catch {
      // still waiting; the next check will try again
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    if (answer.status !== "PENDING") return;
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [submission.refId, answer.status]);

  const close = () => {
    keepSubmission(event._id, null);
    onClose();
  };

  if (answer.status === "SUCCESSFUL") {
    return (
      <div className="rounded-[var(--radius-control)] bg-ok-soft text-ok p-4 space-y-3">
        <div className="flex items-center gap-2 font-semibold"><CheckBadgeIcon className="w-6 h-6" /> Payment confirmed</div>
        <p className="text-sm">
          {(answer.tickets || []).length > 1
            ? `Your ${answer.tickets.length} tickets are on their way by SMS, one message for each, so each can be forwarded.`
            : "Your ticket is on its way by SMS."}
          {answer.sentTo ? ` Sent to ${answer.sentTo}.` : ""}
          {answer.emailedTo ? ` ${(answer.tickets || []).length > 1 ? "Each is also on its way" : "A copy is also on its way"} to ${answer.emailedTo}. Check your spam folder if you do not see it.` : ""} You can also open {(answer.tickets || []).length > 1 ? "them" : "it"} here and save the QR code to your phone.
        </p>
        <div className="flex flex-wrap gap-2">
          {(answer.tickets || []).map((t) => (
            <Link key={t._id} href={`${ticketPath(t)}?showOnly=1`} className="btn-secondary btn-sm">Ticket {ticketRef(t)}</Link>
          ))}
        </div>
        <button type="button" className="btn-ghost btn-sm" onClick={close}>Done</button>
      </div>
    );
  }
  if (answer.status !== "PENDING") {
    return (
      <div className="rounded-[var(--radius-control)] bg-bad-soft text-bad p-4 space-y-2">
        <div className="flex items-center gap-2 font-semibold"><ExclamationTriangleIcon className="w-6 h-6" /> Payment not confirmed</div>
        <p className="text-sm">No ticket was issued for transaction {submission.transactionId}. If money left your wallet, keep the payment message and contact us.</p>
        {answer.reason && <div className="text-xs">Reason: {String(answer.reason)}</div>}
        <button type="button" className="btn-ghost btn-sm" onClick={close}>Try again</button>
      </div>
    );
  }
  return (
    <div role="status" className="rounded-[var(--radius-control)] bg-warn-soft text-warn p-4 space-y-2">
      <div className="flex items-center gap-2 font-semibold"><ClockIcon className="w-6 h-6" /> Waiting for confirmation</div>
      <p className="text-sm">{submission.summary}</p>
      <p className="text-sm">
        An agent is checking transaction <strong className="break-words">{submission.transactionId}</strong>. Once it is confirmed, your ticket arrives by SMS on {submission.phone}. You can close this page; do not pay again.
      </p>
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" className="btn-ghost btn-sm" onClick={check} disabled={checking}>{checking ? "Checking..." : "Check now"}</button>
        <button type="button" className="btn-ghost btn-sm" onClick={close}>Buy another ticket</button>
      </div>
    </div>
  );
}
