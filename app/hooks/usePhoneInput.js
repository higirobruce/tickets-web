import { useState } from "react";
import { countryHint, isMobileIn, readNumber } from "../lib/phone";
import { useT } from "../lib/i18n/client";

/**
 * A phone number typed next to a country choice. The country starts as `defaultCode` (Burundi), changes when
 * it is picked, and moves by itself when the number is typed with + or 00 and another offered country's code.
 */
export default function usePhoneInput(countries, defaultCode = "257", initial = "") {
  const t = useT();
  const [value, setValue] = useState(initial);
  const [picked, setPicked] = useState(null);
  const fallback = countries.includes(defaultCode) ? defaultCode : countries[0];
  const code = picked && countries.includes(picked) ? picked : fallback;

  const read = () => readNumber(value, code, countries);

  function type(next) {
    setValue(next);
    const typed = readNumber(next, code, countries);
    if (typed.code && typed.code !== code) setPicked(typed.code);
  }

  function reset() {
    setValue("");
    setPicked(null);
  }

  /** What is wrong with what was typed, in words, or null (also null when nothing was typed). */
  function problem() {
    if (!value.trim()) return null;
    const typed = read();
    if (!typed.code) return t("There is no SMS route for that country. Available: {countries}.", { countries: countries.map((c) => `+${c}`).join(", ") });
    if (!isMobileIn(typed.code, typed.local)) return t("Enter the phone number after +{code}: {hint}.", { code: typed.code, hint: t(countryHint(typed.code)) });
    return null;
  }

  return { value, code, countries, setCode: setPicked, type, reset, read, problem };
}
