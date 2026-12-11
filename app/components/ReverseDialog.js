"use client";
import { useState } from "react";
import Modal from "./Modal";
import { api } from "../lib/api";
import { useT } from "../lib/i18n/client";

const STEPS = 4;

/**
 * Taking a confirmed payment back, in four steps that each ask for something: read what it does, say why,
 * prove who you are and which payment you mean, then say yes once more.
 */
export default function ReverseDialog({ payment, onClose, onReversed }) {
  const t = useT();
  const [step, setStep] = useState(1);
  const [reason, setReason] = useState("");
  const [checked, setChecked] = useState(false);
  const [reference, setReference] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const ref = payment.refId.slice(0, 8);
  const amount = `${t.num(payment.amount)} ${payment.currency || "BIF"}`;
  const phone = payment.ticketPhone || payment.phone;
  const tooLate = payment.used > 0;

  const go = (to) => {
    setError(null);
    setStep(to);
  };

  function next(e) {
    e.preventDefault();
    if (step === 2) {
      if (reason.trim().length < 5) return setError(t("Write why the payment is being reversed."));
      if (!checked) return setError(t("Tick the box once you have checked the merchant records."));
    }
    if (step === 3) {
      if (reference.trim().toLowerCase() !== ref.toLowerCase()) return setError(t("Type the reference exactly: {reference}", { reference: ref }));
      if (!password) return setError(t("Enter your password."));
    }
    if (step < STEPS) return go(step + 1);
    reverse();
  }

  async function reverse() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.post(`/agent/payments/${payment.refId}/reverse`, { reason, checked, reference, password });
      onReversed(t.n(res.tickets, "Reversed {txn}. {count} ticket cancelled, and the buyer has been told.", "Reversed {txn}. {count} tickets cancelled, and the buyer has been told.", { txn: payment.transactionId }));
    } catch (err) {
      setBusy(false);
      if (err.data?.wrongPassword) {
        setPassword("");
        setStep(3);
      }
      setError(`${err.message || err}`);
    }
  }

  const facts = [
    [t("Transaction ID"), payment.transactionId],
    [t("Reference"), ref],
    [t("Amount"), amount],
    [t("Buyer"), [payment.buyer, `+${payment.phone}`, payment.email].filter(Boolean).join(" · ")],
    [t("Event"), payment.event?.title],
    [t("Tickets"), `${payment.quantity} × ${payment.package} (${payment.tickets.join(", ")})`],
    [t("Confirmed by"), payment.decidedBy ? t(payment.decidedBy) : "—"],
  ];

  return (
    <Modal
      title={t("Reverse this payment")}
      subtitle={t("Step {step} of {steps}", { step, steps: STEPS })}
      onClose={busy ? () => {} : onClose}
      wide
      footer={
        <>
          <button type="button" className="btn-ghost" disabled={busy} onClick={step === 1 ? onClose : () => go(step - 1)}>{step === 1 ? t("Keep the payment") : t("Back")}</button>
          {!tooLate && (
            <button type="submit" form="reverse-form" className={step === STEPS ? "btn-danger" : "btn-primary"} disabled={busy}>
              {busy ? t("Working...") : step === STEPS ? t("Yes, reverse {amount}", { amount }) : t("Continue")}
            </button>
          )}
        </>
      }
    >
      <form id="reverse-form" onSubmit={next} noValidate className="space-y-4">
        {step === 1 && (
          <>
            <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
              {facts.map(([label, value]) => (
                <div key={label} className="contents"><dt className="text-ink-soft">{label}</dt><dd className="font-medium break-words max-sm:mb-1">{value}</dd></div>
              ))}
            </dl>
            {tooLate ? (
              <div role="alert" className="notice-bad">{t("Someone has already entered with one of these tickets, so this payment cannot be reversed.")}</div>
            ) : (
              <div className="notice-warn space-y-1">
                <p className="font-semibold">{t("What happens")}</p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>{t.n(payment.quantity, "The ticket stops working at the gate.", "All {count} tickets stop working at the gate.")}</li>
                  <li>{t("{amount} comes out of the revenue.", { amount })}</li>
                  <li>{t.n(payment.quantity, "The place goes back on sale.", "The {count} places go back on sale.")}</li>
                  <li>{payment.email ? t("The buyer is told by SMS to +{phone} and by email to {email}.", { phone, email: payment.email }) : t("The buyer is told by SMS to +{phone}.", { phone })}</li>
                  <li>{t("No money is sent back. If the buyer is owed money, you pay it back yourself.")}</li>
                  <li className="font-semibold">{t("It cannot be undone.")}</li>
                </ul>
              </div>
            )}
          </>
        )}
        {step === 2 && (
          <>
            <div>
              <label htmlFor="reverse-reason" className="label">{t("Why is this payment being reversed?")}</label>
              <textarea id="reverse-reason" className="input min-h-24" maxLength={300} placeholder={t("For example: the same payment was recorded twice")} value={reason} onChange={(e) => setReason(e.target.value)} />
              <p className="mt-1 text-xs text-ink-soft">{t("Kept with the payment. The buyer does not see it.")}</p>
            </div>
            <label className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" className="mt-0.5 size-4" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
              <span>{t("I have checked the merchant records, and this is the payment that must be reversed.")}</span>
            </label>
          </>
        )}
        {step === 3 && (
          <>
            <div>
              <label htmlFor="reverse-reference" className="label">{t("Type the payment reference: {reference}", { reference: <span className="font-semibold select-none">{ref}</span> })}</label>
              <input id="reverse-reference" className="input" autoComplete="off" autoCapitalize="none" spellCheck={false} value={reference} onChange={(e) => setReference(e.target.value)} />
            </div>
            <div>
              <label htmlFor="reverse-password" className="label">{t("Your password")}</label>
              <input id="reverse-password" type="password" className="input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
          </>
        )}
        {step === STEPS && (
          <div className="notice-bad space-y-2">
            <p className="font-semibold">{t("Last check. Reverse {amount} paid from +{phone}?", { amount, phone: payment.phone })}</p>
            <p>{t.n(payment.quantity, "The ticket {tickets} is cancelled at once. This cannot be undone.", "{count} tickets are cancelled at once: {tickets}. This cannot be undone.", { tickets: payment.tickets.join(", ") })}</p>
            <p>{t("Reason: {reason}", { reason: reason.trim() })}</p>
          </div>
        )}
        {error && <div role="alert" className="notice-bad">{error}</div>}
      </form>
    </Modal>
  );
}
