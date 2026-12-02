import { useState } from "react";
import { localNumber } from "../lib/phone";

/**
 * "Send the tickets to a different number": whether it is open, what was typed, and whether it is fine.
 * `rule` is the payment method's phone rule (country code, pattern, hint).
 */
export default function useTicketPhone(rule) {
  const [open, setOpenState] = useState(false);
  const [value, setValue] = useState("");
  const digits = open ? localNumber(value, rule?.countryCode) : "";
  const setOpen = (on) => {
    setOpenState(on);
    if (!on) setValue("");
  };
  /** What is wrong with it, in words, or null. */
  const problem = () => {
    if (!open) return null;
    if (!digits) return "Enter the number for the tickets, or use the same number.";
    if (rule?.pattern && !new RegExp(rule.pattern).test(digits)) return `Number for the tickets: ${rule.hint}`;
    return null;
  };
  return { open, setOpen, value, setValue, digits, problem };
}
