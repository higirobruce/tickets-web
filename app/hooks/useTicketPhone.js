import { useState } from "react";
import { isMobileIn } from "../lib/phone";
import useCountries from "./useCountries";
import { useT } from "../lib/i18n/client";
import usePhoneInput from "./usePhoneInput";

/**
 * "Send the tickets to a different number": whether it is open, what was typed, which country, and whether it is fine.
 * `rule` is the payment method's phone rule (country code, pattern, hint); its country is always on offer, the
 * others are the ones the server can text.
 */
export default function useTicketPhone(rule) {
  const t = useT();
  const served = useCountries();
  const countries = rule?.countryCode && !served.includes(rule.countryCode) ? [rule.countryCode, ...served] : served;
  const [open, setOpenState] = useState(false);
  const input = usePhoneInput(countries, rule?.countryCode);
  const typed = open ? input.read() : { code: input.code, local: "" };
  const digits = typed.local;
  const code = typed.code || input.code;
  const setOpen = (on) => {
    setOpenState(on);
    if (!on) input.reset();
  };
  /** What is wrong with it, in words, or null. */
  const problem = () => {
    if (!open) return null;
    if (!digits) return t("Enter the number for the tickets, or use the same number.");
    if (!typed.code) return input.problem();
    if (typed.code === rule?.countryCode && rule?.pattern) {
      return new RegExp(rule.pattern).test(digits) ? null : t("Number for the tickets: {hint}", { hint: t(rule.hint) });
    }
    return isMobileIn(typed.code, digits) ? null : input.problem();
  };
  return { ...input, open, setOpen, digits, code, problem, ticketCountry: digits && code !== rule?.countryCode ? code : undefined };
}
