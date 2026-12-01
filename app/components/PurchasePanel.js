"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CheckBadgeIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import usePayment from "../hooks/usePayment";
import useProviders from "../hooks/useProviders";
import Loader from "./Loader";
import { saleState } from "../lib/events";
import { ticketPath, ticketRef } from "../lib/tickets";
import { localNumber } from "../lib/phone";

const LOGOS = {
  momo: { src: "/images/mtn-2.png", width: 37, height: 24 },
  lumicash: { src: "/images/lumicash.png", width: 24, height: 24 },
};
const PLACEHOLDERS = { momo: "78xxxxxxx", lumicash: "6xxxxxxx", mock: "79xxxxxx" };
const LOOKUP_DELAY_MS = 600;
const NO_LOOKUP = { checking: false, ok: false, name: null, reason: null, digits: null };

/** The providers that can take this currency, and the one in use (the chosen one if it fits, else the first). */
function pickProvider(providers, currency, providerId) {
  const options = providers.filter((p) => !(p.currencies || []).length || p.currencies.includes(currency));
  return { options, provider: options.find((p) => p.id === providerId) || options[0] || null };
}

/** A provider's mark at its own proportions. */
function ProviderLogo({ id }) {
  return <Image {...LOGOS[id]} alt="" className="shrink-0 rounded-sm" />;
}

/** Package picker plus the payment method, payment form and result. Lives on the event page. */
export default function PurchasePanel({ event }) {
  const packages = event.packages || [];
  const state = saleState(event);
  const closed = state === "past" || state === "cancelled" || state === "postponed"; // the backend refuses these
  const buyable = closed ? [] : packages.filter((p) => !p.soldOut);
  // With one ticket on sale there is nothing to choose, so the payment form is there straight away.
  const [selected, setSelected] = useState(() => (buyable.length === 1 ? buyable[0] : null));
  const [quantity, setQuantity] = useState(1);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [formError, setFormError] = useState(null);
  const [providerId, setProviderId] = useState(null);
  const [lookup, setLookup] = useState(NO_LOOKUP);
  const { providers, loading: providersLoading, error: providersError } = useProviders();
  const currency = selected?.currency || "BIF";
  const { options, provider } = pickProvider(providers, currency, providerId);
  const payment = usePayment(event, selected, provider);
  const locked = payment.busy || payment.unresolved; // a payment is under way; nothing may start another
  const phoneRule = provider?.phone;
  const digits = localNumber(phone, phoneRule?.countryCode);
  const phoneValid = !phoneRule || new RegExp(phoneRule.pattern).test(digits);
  const needsLookup = provider?.id === "lumicash";
  const holderConfirmed = lookup.ok && lookup.digits === digits; // the holder shown is for the number typed now

  // The payment still waiting for a final status, and the provider it went through (for its copy).
  const pending = payment.pendingRef;
  const payProvider = (pending && providers.find((p) => p.id === pending.providerId)) || provider;
  const payLabel = payProvider?.label || "the provider";
  // Lumicash answers synchronously, and a failed start may already have moved money:
  // either way there is nothing to approve on the phone, only an outcome to confirm.
  const synchronous = (pending?.providerId || provider?.id) === "lumicash" || payment.uncertain;
  // A resumed reference for another package or provider than the one on screen: resolve it first.
  const mismatch = Boolean(pending) && !providersLoading && (selected?._id !== pending.packageId || provider?.id !== pending.providerId);
  const resolveFirst = payment.timedOut || payment.unknownOutcome || mismatch;
  const shortRef = payment.refId ? payment.refId.slice(0, 8) : null;

  // After a reload, show the package and provider of the payment being resumed,
  // even over a package that was selected automatically.
  useEffect(() => {
    if (!pending) return;
    const pkg = packages.find((p) => p._id === pending.packageId);
    if (pkg) setSelected(pkg);
    setProviderId(pending.providerId);
    // Only a newly resumed reference should move the selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending?.refId]);

  // Lumicash: confirm the wallet holder once the number looks complete.
  useEffect(() => {
    setLookup(NO_LOOKUP);
    if (!needsLookup || !digits || !phoneValid) return;
    let live = true;
    const t = setTimeout(async () => {
      setLookup({ ...NO_LOOKUP, checking: true });
      const result = await payment.lookup(digits);
      if (live) setLookup({ checking: false, ok: Boolean(result.ok), name: result.name || null, reason: result.reason || null, digits });
    }, LOOKUP_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // payment.lookup is a fresh function each render; the inputs below are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsLookup, digits, phoneValid, provider?.id]);

  function choose(pkg) {
    if (!payment.reset()) return;
    const next = pickProvider(providers, pkg.currency || "BIF", providerId).provider;
    if (next?.id !== provider?.id) setPhone("");
    setSelected(pkg);
    setQuantity(1);
    setFormError(null);
  }

  function chooseProvider(p) {
    if (!payment.reset()) return;
    setProviderId(p.id);
    setPhone("");
    setFormError(null);
  }

  function submit(e) {
    e.preventDefault();
    setFormError(null);
    if (!phoneValid) {
      setFormError(phoneRule.hint);
      return;
    }
    if (needsLookup && !holderConfirmed) return;
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setFormError("That email address does not look right.");
      return;
    }
    payment.pay(digits, quantity, { name: name.trim() || undefined, email: email.trim() || undefined });
  }

  const total = selected ? selected.price * quantity : 0;
  const finished = payment.status && payment.status !== "pending";
  const logo = provider && LOGOS[provider.id];

  return (
    <div className="card p-5 space-y-5">
      <div className="space-y-3">
        <h2 className="font-display font-medium text-lg">Tickets</h2>
        {state === "past" && <div className="notice-warn">This event has ended. Tickets are no longer on sale.</div>}
        {state === "cancelled" && <div className="notice-bad">This event has been cancelled. Tickets are not on sale.</div>}
        {state === "sold-out" && <div className="notice-warn">All tickets for this event are sold out.</div>}
        {state === "no-tickets" && <p className="text-sm text-ink-soft">Tickets for this event are not sold online.</p>}
        {state === "postponed" && (
          <div className="notice-warn">This event has been postponed. Tickets are not on sale until a new date is set.</div>
        )}
        {!selected && buyable.length > 1 && <p className="text-sm text-ink-soft">Choose a ticket to continue.</p>}
        <div className="grid gap-2" role="radiogroup" aria-label="Ticket package">
          {packages.map((pkg) => {
            const active = selected?._id === pkg._id || (selected && !pkg._id && selected.title === pkg.title);
            const disabled = closed || pkg.soldOut || locked;
            const fewLeft = typeof pkg.remaining === "number" && pkg.remaining > 0 && pkg.remaining <= 10;
            return (
              <button
                key={pkg._id || pkg.title}
                type="button"
                role="radio"
                aria-checked={Boolean(active)}
                disabled={disabled}
                onClick={() => choose(pkg)}
                className={`flex items-center justify-between gap-3 rounded-[var(--radius-control)] px-4 py-3 text-left ring-1 transition-colors cursor-pointer ${
                  active ? "ring-2 ring-brand bg-brand-soft" : "ring-line hover:ring-brand/60"
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                <span className="flex min-w-0 items-center gap-3 font-medium">
                  {!closed && (
                    <span aria-hidden="true" className={`size-4.5 shrink-0 rounded-full bg-surface ${active ? "border-[5px] border-brand" : "border-2 border-ink-soft/40"}`} />
                  )}
                  {pkg.title}
                </span>
                <span className="flex items-center gap-2">
                  {pkg.soldOut && <span className="chip-muted">Sold out</span>}
                  {!pkg.soldOut && fewLeft && <span className="chip-warn">{pkg.remaining} left</span>}
                  <span className="font-display font-semibold tabular-nums whitespace-nowrap">
                    {pkg.price?.toLocaleString()} {pkg.currency || "BIF"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {selected && !finished && providersLoading && <Loader />}

      {selected && !finished && !providersLoading && !provider && (
        providersError
          ? <div className="notice-bad">Online payment is temporarily unavailable. Please try again later.</div>
          : <div className="notice-warn">Online payment is not available for tickets priced in {currency}.</div>
      )}

      {selected && !finished && provider && (
        <form onSubmit={submit} className="space-y-4" aria-busy={locked}>
          {options.length > 1 && (
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
              {options.map((p) => {
                const active = p.id === provider.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={locked}
                    onClick={() => chooseProvider(p)}
                    className={`flex items-center gap-3 rounded-[var(--radius-control)] px-4 py-3 text-left ring-1 transition-colors cursor-pointer ${
                      active ? "ring-2 ring-brand bg-brand-soft" : "ring-line hover:ring-brand/60"
                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    {LOGOS[p.id] && <ProviderLogo id={p.id} />}
                    <span className="text-sm font-medium leading-tight">{p.label}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="grid grid-cols-[1fr_auto] gap-3 items-end">
            <div>
              <label htmlFor="tel" className="label">Enter a telephone number for payment</label>
              <div className="relative">
                {phoneRule && (
                  <span className="absolute inset-y-0 left-3 flex items-center text-sm text-ink-soft">+{phoneRule.countryCode}</span>
                )}
                <input
                  id="tel"
                  type="tel"
                  inputMode="numeric"
                  className={`input ${phoneRule ? "pl-14" : ""}`}
                  placeholder={PLACEHOLDERS[provider?.id] || ""}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  disabled={locked}
                />
              </div>
            </div>
            <div>
              <label htmlFor="qty" className="label">Tickets</label>
              <select id="qty" className="input w-20" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} disabled={locked}>
                {Array.from({ length: Math.max(1, Math.min(6, typeof selected.remaining === "number" ? selected.remaining : 6)) }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="buyerName" className="label">Name (optional)</label>
              <input id="buyerName" className="input" value={name} onChange={(e) => setName(e.target.value)} disabled={locked} autoComplete="name" />
            </div>
            <div>
              <label htmlFor="buyerEmail" className="label">Email for a copy (optional)</label>
              <input id="buyerEmail" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} disabled={locked} autoComplete="email" />
            </div>
          </div>
          {needsLookup && lookup.checking && <p className="text-sm text-ink-soft">Checking the wallet holder…</p>}
          {needsLookup && holderConfirmed && lookup.name && <p className="text-sm">Wallet holder: <span className="font-semibold">{lookup.name}</span></p>}
          {needsLookup && holderConfirmed && !lookup.name && <p className="text-sm">Wallet found</p>}
          {needsLookup && !lookup.checking && !lookup.ok && lookup.reason && <div className="notice-bad">{lookup.reason}</div>}
          {formError && <div role="alert" className="notice-bad">{formError}</div>}
          {payment.error && <div role="alert" className="notice-bad">{payment.error}</div>}
          <div className="flex items-center justify-between text-sm">
            <span className="text-ink-soft">Total</span>
            <span className="font-display font-semibold text-lg tabular-nums">{total.toLocaleString()} {currency}</span>
          </div>
          {!locked && (
            <button type="submit" className="btn-primary btn-lg w-full !whitespace-normal" disabled={needsLookup && !holderConfirmed}>
              {logo && <ProviderLogo id={provider.id} />}
              Pay {total.toLocaleString()} {currency}
              {needsLookup && phoneRule && ` from +${phoneRule.countryCode} ${digits}`}
            </button>
          )}
        </form>
      )}

      {!finished && payment.busy && !resolveFirst && (
        <div className="space-y-2">
          <Loader />
          <p className="text-sm text-center text-ink-soft">
            {synchronous
              ? `Checking the payment with ${payLabel}. Keep this page open.`
              : `Approve the payment on your phone. Keep this page open; we check with ${payLabel} every few seconds.`}
          </p>
        </div>
      )}

      {!finished && resolveFirst && (
        <div className="space-y-2">
          <div className="notice-warn">
            {payment.unknownOutcome
              ? "We could not reach the server to confirm your payment. If your phone or wallet shows a debit, do not pay again."
              : synchronous
                ? `We could not confirm this payment with ${payLabel}. Reference ${shortRef}. If your wallet was debited, do not pay again: check again, or keep the reference for support.`
                : `No confirmation from ${payLabel} yet. If you approved the payment on your phone, check again. Your ticket will also arrive by SMS.`}
          </div>
          {payment.refId && (
            <button type="button" onClick={payment.checkAgain} className="btn-ghost w-full">Check again</button>
          )}
          <div className="text-center text-sm">
            <button type="button" onClick={payment.startOver} className="underline text-ink-soft hover:text-ink cursor-pointer">
              Start a new payment
            </button>
            <p className="text-xs text-ink-soft">
              {synchronous || payment.unknownOutcome
                ? "Only if your wallet was not debited. Paying again would charge you twice."
                : "Only if you did not approve the first request. Approving both would charge you twice."}
            </p>
          </div>
        </div>
      )}

      {payment.status === "SUCCESSFUL" && (
        <div className="rounded-[var(--radius-control)] bg-ok-soft text-ok p-4 space-y-3">
          <div className="flex items-center gap-2 font-semibold">
            <CheckBadgeIcon className="w-6 h-6" /> Payment received
          </div>
          <p className="text-sm">
            Thank you. Your ticket is on its way by SMS; you can also open it here and save the QR code to your phone.
          </p>
          {payment.testMode && <div className="text-xs">Test mode: no money was taken for this ticket.</div>}
          {payment.tickets.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {payment.tickets.map((t) => (
                <Link key={t._id} href={`${ticketPath(t)}?showOnly=1`} className="btn-secondary btn-sm">
                  Ticket {ticketRef(t)}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {finished && payment.status !== "SUCCESSFUL" && (
        <div className="rounded-[var(--radius-control)] bg-bad-soft text-bad p-4 space-y-2">
          <div className="flex items-center gap-2 font-semibold">
            <ExclamationTriangleIcon className="w-6 h-6" /> Payment {String(payment.status).toLowerCase()}
          </div>
          <p className="text-sm">The payment did not go through. No ticket was issued; you can try again.</p>
          {payment.reason && <div className="text-xs">Reason: {String(payment.reason)}</div>}
          <button type="button" onClick={payment.startOver} className="btn-ghost btn-sm">Try again</button>
        </div>
      )}
    </div>
  );
}
