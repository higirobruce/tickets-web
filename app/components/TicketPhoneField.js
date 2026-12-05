"use client";
import PhoneField from "./PhoneField";
import { useT } from "../lib/i18n/client";

/**
 * Under the number that pays: a way to say the tickets should go to someone else's phone. Closed unless
 * asked for, so the usual buyer sees only a line of text.
 */
export default function TicketPhoneField({ ticketPhone, rule, payerDigits, quantity, disabled = false, id = "ticket-tel" }) {
  const t = useT();
  const { open, setOpen } = ticketPhone;
  if (!rule) return null;
  if (!open) {
    return (
      <button type="button" className="link text-sm" aria-expanded="false" disabled={disabled} onClick={() => setOpen(true)}>
        {t("Send the tickets to a different number")}
      </button>
    );
  }
  return (
    <div className="space-y-2 rounded-[var(--radius-control)] bg-brand-soft p-3">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="label !mb-0">{t("Number to receive the tickets")}</label>
        <button type="button" className="link text-sm" disabled={disabled} onClick={() => setOpen(false)}>{t("Use the same number")}</button>
      </div>
      <PhoneField id={id} phone={ticketPhone} disabled={disabled} />
      <p className="text-xs text-ink-soft" role="note">
        {quantity > 1 ? t("The {count} tickets go to this number, one SMS for each.", { count: quantity }) : t("The ticket goes to this number by SMS.")}{" "}
        {t("The payment request goes to {number}.", { number: payerDigits ? `+${rule.countryCode} ${payerDigits}` : t("the number above") })}
      </p>
    </div>
  );
}
