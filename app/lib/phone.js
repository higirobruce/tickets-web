import { msg } from "./i18n/core";

/** TikEventz serves Burundi: numbers typed into the app are Burundian unless a payment method says otherwise. */
export const COUNTRY_CODE = "257";

/**
 * The part of a number after the country code, however it was typed: with spaces or dashes, or
 * with +257, 257 or 00257 in front.
 */
export function localNumber(input, countryCode = COUNTRY_CODE) {
  let digits = String(input).replace(/\D/g, "");
  if (digits.startsWith(`00${countryCode}`)) digits = digits.slice(countryCode.length + 2);
  // No local number is long enough to be mistaken for one with the country code in front.
  else if (digits.startsWith(countryCode) && digits.length >= countryCode.length + 8) digits = digits.slice(countryCode.length);
  return digits;
}

/** A Burundian mobile number: 8 digits starting with 6 or 7. */
export const isMobile = (local) => /^[67]\d{7}$/.test(local);

export const MOBILE_HINT = msg("Enter the 8-digit phone number after +257, starting with 6 or 7.");

/**
 * Countries the organiser can send an SMS to by hand. `mobile` is the part after the country code; a country
 * the server routes but is not listed here accepts any 6 to 12 digits.
 */
export const COUNTRIES = {
  "257": { name: "Burundi", iso: "BI", mobile: /^[67]\d{7}$/, hint: msg("8 digits starting with 6 or 7"), example: "79xxxxxx" },
  "250": { name: "Rwanda", iso: "RW", mobile: /^7\d{8}$/, hint: msg("9 digits starting with 7"), example: "78xxxxxxx" },
};

export const countryName = (code) => COUNTRIES[code]?.name ?? `+${code}`;
/** Short label for the selector, where a full name would not fit. */
export const countryIso = (code) => COUNTRIES[code]?.iso ?? "";
/** The hint and the example are given in English, for the caller to translate. */
export const countryHint = (code) => COUNTRIES[code]?.hint ?? msg("6 to 12 digits");
export const countryExample = (code) => COUNTRIES[code]?.example ?? msg("number");
export const isMobileIn = (code, local) => (COUNTRIES[code]?.mobile ?? /^\d{6,12}$/).test(local);

/** The country a full number (digits, with its country code) belongs to, among the ones offered. */
export function countryOf(number, codes) {
  const digits = String(number || "").replace(/\D/g, "");
  return [...codes].sort((a, b) => b.length - a.length).find((code) => digits.startsWith(code));
}

/**
 * What was typed, split into a country code and the number after it. With a + or 00 in front the country is
 * read from the number itself (and is null when none of `codes` matches). Without one, the number belongs to
 * `code`, unless it plainly carries another offered country's code in front. A leading 0 is dropped for Rwanda.
 */
export function readNumber(input, code, codes) {
  const raw = String(input).trim();
  let digits = raw.replace(/\D/g, "");
  const explicit = raw.startsWith("+") || digits.startsWith("00");
  if (digits.startsWith("00")) digits = digits.slice(2);
  let use = code;
  if (explicit) {
    use = countryOf(digits, codes) ?? null;
    if (use) digits = digits.slice(use.length);
  } else if (!isMobileIn(code, digits)) {
    for (const other of codes) {
      if (digits.startsWith(other) && isMobileIn(other, digits.slice(other.length))) {
        use = other;
        digits = digits.slice(other.length);
        break;
      }
    }
  }
  if (use === "250" && digits.length === 10 && digits.startsWith("0")) digits = digits.slice(1);
  return { code: use, local: digits };
}
