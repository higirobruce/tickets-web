"use client";

/**
 * Under the number that pays: a way to say the tickets should go to someone else's phone. Closed unless
 * asked for, so the usual buyer sees only a line of text.
 */
export default function TicketPhoneField({ ticketPhone, rule, payerDigits, quantity, disabled = false, id = "ticket-tel" }) {
  const { open, setOpen, value, setValue } = ticketPhone;
  if (!rule) return null;
  if (!open) {
    return (
      <button type="button" className="link text-sm" aria-expanded="false" disabled={disabled} onClick={() => setOpen(true)}>
        Send the tickets to a different number
      </button>
    );
  }
  return (
    <div className="space-y-2 rounded-[var(--radius-control)] bg-brand-soft p-3">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="label !mb-0">Number to receive the tickets</label>
        <button type="button" className="link text-sm" disabled={disabled} onClick={() => setOpen(false)}>Use the same number</button>
      </div>
      <div className="relative">
        <span className="absolute inset-y-0 left-3 flex items-center text-sm text-ink-soft">+{rule.countryCode}</span>
        <input id={id} type="tel" inputMode="numeric" className="input pl-14" placeholder="79xxxxxx" value={value} onChange={(e) => setValue(e.target.value)} disabled={disabled} autoComplete="off" />
      </div>
      <p className="text-xs text-ink-soft" role="note">
        {quantity > 1 ? `The ${quantity} tickets go to this number, one SMS for each.` : "The ticket goes to this number by SMS."}{" "}
        The payment request goes to {payerDigits ? `+${rule.countryCode} ${payerDigits}` : "the number above"}.
      </p>
    </div>
  );
}
