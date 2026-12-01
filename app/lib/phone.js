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

export const MOBILE_HINT = "Enter the 8-digit phone number after +257, starting with 6 or 7.";
