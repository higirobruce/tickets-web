"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CheckBadgeIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import usePayment from "../hooks/usePayment";
import useProviders from "../hooks/useProviders";
import Loader from "./Loader";
import { MerchantForm, MerchantStatus, readSubmission } from "./MerchantPayment";
import { MAX_TICKETS, saleState } from "../lib/events";
import TicketPhoneField from "./TicketPhoneField";
import EmailField from "./EmailField";
import { validEmail } from "../lib/email";
import useTicketPhone from "../hooks/useTicketPhone";
import { ticketPath, ticketRef } from "../lib/tickets";
import { localNumber } from "../lib/phone";
import { msg } from "../lib/i18n/core";
import { useT } from "../lib/i18n/client";

const LOGOS = {
  momo: { src: "/images/mtn-2.png", width: 37, height: 24 },
  lumicash: { src: "/images/lumicash.png", width: 24, height: 24 },
};
const PLACEHOLDERS = { momo: "78xxxxxxx", lumicash: "6xxxxxxx", mock: "79xxxxxx" };
const LOOKUP_DELAY_MS = 600;
const NO_LOOKUP = { checking: false, ok: false, name: null, reason: null, digits: null };
const OUTCOMES = { FAILED: msg("Payment failed"), EXPIRED: msg("Payment expired"), REJECTED: msg("Payment rejected") };

/** The payment methods that can take this currency, and the one chosen. A single method needs no choosing. */
function pickProvider(providers, currency, providerId) {
  const options = providers.filter((p) => !(p.currencies || []).length || p.currencies.includes(currency));
  return { options, provider: options.find((p) => p.id === providerId) || (options.length === 1 ? options[0] : null) };
}

/** A provider's mark at its own proportions. */
function ProviderLogo({ id }) {
  return <Image {...LOGOS[id]} alt="" className="shrink-0 rounded-sm" />;
}

/** What the event sells and for how much, with nothing to choose: for when it is bought from agents. */
function PriceList({ packages }) {
  const t = useT();
  return (
    <ul className="divide-y divide-hair rounded-[var(--radius-control)] ring-1 ring-line" aria-label={t("Ticket prices")}>
      {packages.map((pkg) => (
        <li key={pkg._id || pkg.title} className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="min-w-0 font-medium break-words">{pkg.title}</span>
          <span className="flex items-center gap-2">
            {pkg.soldOut && <span className="chip-muted">{t("Sold out")}</span>}
            {!pkg.soldOut && pkg.remaining > 0 && pkg.remaining <= 10 && <span className="chip-warn">{t.n(pkg.remaining, "{count} left", "{count} left")}</span>}
            <span className="font-display font-semibold tabular-nums whitespace-nowrap">{t.num(pkg.price)} {pkg.currency || "BIF"}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Why nothing is on sale, when nothing is. */
function SaleNotice({ state, online }) {
  const t = useT();
  if (state === "past") return <div className="notice-warn">{t("This event has ended. Tickets are no longer on sale.")}</div>;
  if (state === "cancelled") return <div className="notice-bad">{t("This event has been cancelled. Tickets are not on sale.")}</div>;
  if (state === "sold-out") return <div className="notice-warn">{t("All tickets for this event are sold out.")}</div>;
  if (state === "no-tickets") return <p className="text-sm text-ink-soft">{online ? t("Tickets for this event are not sold online.") : t("No tickets are on sale for this event.")}</p>;
  if (state === "postponed") return <div className="notice-warn">{t("This event has been postponed. Tickets are not on sale until a new date is set.")}</div>;
  return null;
}

/**
 * Buying on the event page, in two steps: choose a ticket and how many, press Pay, then choose how to
 * pay. Mobile money is taken here; a merchant code payment is made on the phone and confirmed by an agent.
 * With `online` off there is no checkout, only the prices and the way to the agents; a payment sent
 * before it was switched off is still followed to its end.
 */
export default function PurchasePanel({ event, online = true }) {
  const t = useT();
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
  const [step, setStep] = useState("pick"); // "pick" a ticket, then "pay" for it
  const [submission, setSubmission] = useState(null); // a merchant transaction ID waiting for its answer
  const card = useRef(null);
  const { providers, loading: providersLoading, error: providersError } = useProviders(event?._id);
  const currency = selected?.currency || "BIF";
  const { options, provider } = pickProvider(providers, currency, providerId);
  const payment = usePayment(event, selected, provider);
  const locked = payment.busy || payment.unresolved; // a payment is under way; nothing may start another
  const phoneRule = provider?.phone;
  const ticketPhone = useTicketPhone(phoneRule);
  const digits = localNumber(phone, phoneRule?.countryCode);
  const phoneValid = !phoneRule || new RegExp(phoneRule.pattern).test(digits);
  const needsLookup = provider?.id === "lumicash";
  const holderConfirmed = lookup.ok && lookup.digits === digits; // the holder shown is for the number typed now

  // The payment still waiting for a final status, and the provider it went through (for its copy).
  const pending = payment.pendingRef;
  const payProvider = (pending && providers.find((p) => p.id === pending.providerId)) || provider;
  const payLabel = payProvider?.label ? t(payProvider.label) : t("the provider");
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
    setStep("pay");
    // Only a newly resumed reference should move the selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending?.refId]);

  // Moving on replaces a long list or form: on a phone, bring the top of the panel back into view.
  useEffect(() => {
    if ((step === "pay" || submission) && card.current?.getBoundingClientRect().top < 80) {
      card.current.scrollIntoView({ block: "start" });
    }
  }, [step, submission]);

  // A buyer who sent a merchant transaction ID and came back sees where it stands.
  useEffect(() => setSubmission(readSubmission(event._id)), [event._id]);

  // Lumicash: confirm the wallet holder once the number looks complete.
  useEffect(() => {
    setLookup(NO_LOOKUP);
    if (!needsLookup || !digits || !phoneValid) return;
    let live = true;
    const timer = setTimeout(async () => {
      setLookup({ ...NO_LOOKUP, checking: true });
      const result = await payment.lookup(digits);
      if (live) setLookup({ checking: false, ok: Boolean(result.ok), name: result.name || null, reason: result.reason || null, digits });
    }, LOOKUP_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // payment.lookup is a fresh function each render; the inputs below are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsLookup, digits, phoneValid, provider?.id]);

  function choose(pkg) {
    if (!payment.reset()) return;
    if ((pkg.currency || "BIF") !== currency) {
      setPhone("");
      setProviderId(null);
    }
    setSelected(pkg);
    setQuantity(1);
    setFormError(null);
  }

  function changeTicket() {
    if (!payment.reset()) return;
    setStep("pick");
    setProviderId(null);
    setPhone("");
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
      setFormError(t(phoneRule.hint));
      return;
    }
    if (needsLookup && !holderConfirmed) return;
    if (email.trim() && !validEmail(email)) {
      setFormError(t("That email address does not look right."));
      return;
    }
    const elsewhere = ticketPhone.problem();
    if (elsewhere) {
      setFormError(elsewhere);
      return;
    }
    payment.pay(digits, quantity, { name: name.trim() || undefined, email: validEmail(email) || undefined }, ticketPhone.digits, ticketPhone.ticketCountry);
  }

  const total = selected ? selected.price * quantity : 0;
  const price = `${t.num(total)} ${currency}`;
  const finished = payment.status && payment.status !== "pending";
  const logo = provider && LOGOS[provider.id];
  // A payment already under way, or finished, belongs to the second step whatever was on screen.
  const paying = Boolean(selected) && (step === "pay" && !closed || Boolean(pending) || Boolean(payment.status) || payment.busy || payment.unknownOutcome);
  const noMethod = online && selected && !providersLoading && options.length === 0 && (
    providersError
      ? <div className="notice-bad">{t("Online payment is temporarily unavailable. Please try again later.")}</div>
      : <div className="notice-warn">{t("Online payment is not available for tickets priced in {currency}.", { currency })}</div>
  );
  const seats = selected ? Math.max(1, Math.min(MAX_TICKETS, typeof selected.remaining === "number" ? selected.remaining : MAX_TICKETS)) : 1;

  if (submission) {
    return (
      <div ref={card} className="card scroll-mt-24 p-5 space-y-5">
        <h2 className="font-display font-medium text-lg">{t("Tickets")}</h2>
        <MerchantStatus event={event} submission={submission} onClose={() => { setSubmission(null); setStep("pick"); }} />
      </div>
    );
  }

  if (!online && !pending && !payment.status && !payment.busy && !payment.unknownOutcome) {
    return (
      <div ref={card} className="card scroll-mt-24 p-5 space-y-4">
        <h2 className="font-display font-medium text-lg">{t("Tickets")}</h2>
        <SaleNotice state={state} online={false} />
        {packages.length > 0 && <PriceList packages={packages} />}
        {state === "on-sale" && (
          <>
            <div className="notice-warn">
              <span className="block font-semibold">{t("Online payment is not available yet")}</span>
              {t("Buy your ticket from one of our agents.")}
            </div>
            <a href="#where-to-buy" className="btn-primary btn-lg w-full">{t("See where to buy")}</a>
          </>
        )}
      </div>
    );
  }

  return (
    <div ref={card} className="card scroll-mt-24 p-5 space-y-5">
      <div className="space-y-3">
        <h2 className="font-display font-medium text-lg">{t("Tickets")}</h2>
        <SaleNotice state={state} online={online} />
        {paying ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] bg-brand-soft px-4 py-3">
            <div className="min-w-0">
              <div className="font-medium break-words">{quantity} × {selected.title}</div>
              <div className="font-display font-semibold text-lg tabular-nums">{price}</div>
            </div>
            {!locked && !payment.status && <button type="button" className="btn-ghost btn-sm" onClick={changeTicket}>{t("Change")}</button>}
          </div>
        ) : (
          <>
            {!selected && buyable.length > 1 && <p className="text-sm text-ink-soft">{t("Choose a ticket to continue.")}</p>}
            <div className="grid gap-2" role="radiogroup" aria-label={t("Ticket package")}>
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
                      {pkg.soldOut && <span className="chip-muted">{t("Sold out")}</span>}
                      {!pkg.soldOut && fewLeft && <span className="chip-warn">{t.n(pkg.remaining, "{count} left", "{count} left")}</span>}
                      <span className="font-display font-semibold tabular-nums whitespace-nowrap">
                        {t.num(pkg.price)} {pkg.currency || "BIF"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {!paying && selected && !closed && (
        <div className="space-y-4">
          {noMethod || (
            <>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <label htmlFor="qty" className="label">{t("Tickets")}</label>
                  <select id="qty" className="input w-20" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>
                    {Array.from({ length: seats }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>
                <div className="text-right">
                  <div className="text-sm text-ink-soft">{t("Total")}</div>
                  <div className="font-display font-semibold text-lg tabular-nums">{price}</div>
                </div>
              </div>
              <button type="button" className="btn-primary btn-lg w-full" disabled={providersLoading} onClick={() => setStep("pay")}>
                {t("Pay {price}", { price })}
              </button>
            </>
          )}
        </div>
      )}

      {paying && !finished && providersLoading && <Loader />}
      {paying && !finished && noMethod}

      {paying && !finished && !providersLoading && options.length > 0 && (
        <div className="space-y-4">
          <div className="space-y-2">
            <div id="method-label" className="label">{t("Choose how to pay")}</div>
            <div className="grid gap-2" role="radiogroup" aria-labelledby="method-label">
              {options.map((p) => {
                const active = p.id === provider?.id;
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
                    <span aria-hidden="true" className={`size-4.5 shrink-0 rounded-full bg-surface ${active ? "border-[5px] border-brand" : "border-2 border-ink-soft/40"}`} />
                    {LOGOS[p.id] && <ProviderLogo id={p.id} />}
                    <span className="min-w-0">
                      <span className="block text-sm font-medium leading-tight">{t(p.label)}</span>
                      {p.note && <span className="block text-xs text-ink-soft">{t(p.note)}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {provider?.instructions && (
            <MerchantForm key={`${selected._id}-${quantity}`} event={event} pkg={selected} quantity={quantity} provider={provider} onSubmitted={setSubmission} />
          )}

          {provider && !provider.instructions && (
            <form onSubmit={submit} className="space-y-4" aria-busy={locked}>
              <div>
                <label htmlFor="tel" className="label">{t("Enter a telephone number for payment")}</label>
                <div className="relative">
                  {phoneRule && (
                    <span className="absolute inset-y-0 left-3 flex items-center text-sm text-ink-soft">+{phoneRule.countryCode}</span>
                  )}
                  <input
                    id="tel"
                    type="tel"
                    inputMode="numeric"
                    className={`input ${phoneRule ? "pl-14" : ""}`}
                    placeholder={PLACEHOLDERS[provider.id] || ""}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={locked}
                  />
                </div>
              </div>
              <TicketPhoneField ticketPhone={ticketPhone} rule={phoneRule} payerDigits={digits} quantity={quantity} disabled={locked} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="buyerName" className="label">{t("Name (optional)")}</label>
                  <input id="buyerName" className="input" value={name} onChange={(e) => setName(e.target.value)} disabled={locked} autoComplete="name" />
                </div>
                <EmailField id="buyerEmail" value={email} onChange={setEmail} disabled={locked} />
              </div>
              {needsLookup && lookup.checking && <p className="text-sm text-ink-soft">{t("Checking the wallet holder…")}</p>}
              {needsLookup && holderConfirmed && lookup.name && <p className="text-sm">{t("Wallet holder: {name}", { name: <span className="font-semibold">{lookup.name}</span> })}</p>}
              {needsLookup && holderConfirmed && !lookup.name && <p className="text-sm">{t("Wallet found")}</p>}
              {needsLookup && !lookup.checking && !lookup.ok && lookup.reason && <div className="notice-bad">{lookup.reason}</div>}
              {formError && <div role="alert" className="notice-bad">{formError}</div>}
              {payment.error && <div role="alert" className="notice-bad">{payment.error}</div>}
              {!locked && (
                <button type="submit" className="btn-primary btn-lg w-full !whitespace-normal" disabled={needsLookup && !holderConfirmed}>
                  {logo && <ProviderLogo id={provider.id} />}
                  {needsLookup && phoneRule ? t("Pay {price} from {number}", { price, number: `+${phoneRule.countryCode} ${digits}` }) : t("Pay {price}", { price })}
                </button>
              )}
            </form>
          )}
        </div>
      )}

      {!finished && payment.busy && !resolveFirst && (
        <div className="space-y-2">
          <Loader />
          <p className="text-sm text-center text-ink-soft">
            {synchronous
              ? t("Checking the payment with {provider}. Keep this page open.", { provider: payLabel })
              : t("Approve the payment on your phone. Keep this page open; we check with {provider} every few seconds.", { provider: payLabel })}
          </p>
        </div>
      )}

      {!finished && resolveFirst && (
        <div className="space-y-2">
          <div className="notice-warn">
            {payment.unknownOutcome
              ? t("We could not reach the server to confirm your payment. If your phone or wallet shows a debit, do not pay again.")
              : synchronous
                ? t("We could not confirm this payment with {provider}. Reference {reference}. If your wallet was debited, do not pay again: check again, or keep the reference for support.", { provider: payLabel, reference: shortRef })
                : t("No confirmation from {provider} yet. If you approved the payment on your phone, check again. Your ticket will also arrive by SMS.", { provider: payLabel })}
          </div>
          {payment.refId && (
            <button type="button" onClick={payment.checkAgain} className="btn-ghost w-full">{t("Check again")}</button>
          )}
          <div className="text-center text-sm">
            <button type="button" onClick={payment.startOver} className="underline text-ink-soft hover:text-ink cursor-pointer">
              {t("Start a new payment")}
            </button>
            <p className="text-xs text-ink-soft">
              {synchronous || payment.unknownOutcome
                ? t("Only if your wallet was not debited. Paying again would charge you twice.")
                : t("Only if you did not approve the first request. Approving both would charge you twice.")}
            </p>
          </div>
        </div>
      )}

      {payment.status === "SUCCESSFUL" && (
        <div className="rounded-[var(--radius-control)] bg-ok-soft text-ok p-4 space-y-3">
          <div className="flex items-center gap-2 font-semibold">
            <CheckBadgeIcon className="w-6 h-6" /> {t("Payment received")}
          </div>
          <p className="text-sm">
            {[
              t("Thank you."),
              payment.tickets.length > 1
                ? t("Your {count} tickets are on their way by SMS, one message for each, so each can be forwarded.", { count: payment.tickets.length })
                : t("Your ticket is on its way by SMS."),
              payment.sentTo && t("Sent to {to}.", { to: payment.sentTo }),
              payment.emailedTo && (payment.tickets.length > 1
                ? t("Each is also on its way to {to}. Check your spam folder if you do not see it.", { to: payment.emailedTo })
                : t("A copy is also on its way to {to}. Check your spam folder if you do not see it.", { to: payment.emailedTo })),
              payment.tickets.length > 1 ? t("You can also open them here and save the QR code to your phone.") : t("You can also open it here and save the QR code to your phone."),
            ].filter(Boolean).join(" ")}
          </p>
          {payment.testMode && <div className="text-xs">{t("Test mode: no money was taken for this ticket.")}</div>}
          {payment.tickets.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {payment.tickets.map((ticket) => (
                <Link key={ticket._id} href={`${ticketPath(ticket)}?showOnly=1`} className="btn-secondary btn-sm">
                  {t("Ticket {reference}", { reference: ticketRef(ticket) })}
                </Link>
              ))}
            </div>
          )}
          {!closed && <button type="button" onClick={() => { payment.startOver(); setStep("pick"); setProviderId(null); }} className="btn-ghost btn-sm">{t("Buy another ticket")}</button>}
        </div>
      )}

      {finished && payment.status !== "SUCCESSFUL" && (
        <div className="rounded-[var(--radius-control)] bg-bad-soft text-bad p-4 space-y-2">
          <div className="flex items-center gap-2 font-semibold">
            <ExclamationTriangleIcon className="w-6 h-6" /> {OUTCOMES[payment.status] ? t(OUTCOMES[payment.status]) : t("Payment not completed")}
          </div>
          <p className="text-sm">{t("The payment did not go through. No ticket was issued; you can try again.")}</p>
          {payment.reason && <div className="text-xs">{t("Reason: {reason}", { reason: t(String(payment.reason)) })}</div>}
          <button type="button" onClick={payment.startOver} className="btn-ghost btn-sm">{t("Try again")}</button>
        </div>
      )}
    </div>
  );
}
