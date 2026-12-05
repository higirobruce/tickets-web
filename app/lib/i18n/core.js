import { createElement, Fragment } from "react";
import dayjs from "dayjs";
import "dayjs/locale/fr";
import { eventTime } from "../format";
import { asLanguage } from "./language";
import FR from "./fr";

/**
 * Text is written in English where it is used and looked up here for French, so a missing line shows
 * in English rather than as a code. `npm run check:i18n` fails when a line has no French.
 * Where one English word needs two French ones, "##place" tells them apart; it is never shown.
 */
const LOCALES = { en: "en-US", fr: "fr-FR" };

/** Marks text held in a constant, to be translated where it is shown. */
export const msg = (text) => text;

/** Fills "{name}" places. With an element among the values, the result is a list React can render. */
function fill(text, values) {
  if (!values) return text;
  let rich = false;
  const parts = String(text).split(/\{(\w+)\}/g).map((part, i) => {
    if (i % 2 === 0) return part;
    const value = part in values ? values[part] : `{${part}}`;
    if (value !== null && typeof value === "object") rich = true;
    return value;
  });
  return rich ? parts.map((part, i) => createElement(Fragment, { key: i }, part)) : parts.join("");
}

const made = {};

/** The translator for a language: t("Save"), t.n(count, "{count} ticket", "{count} tickets"), t.num, t.date. */
export function translator(code) {
  const lang = asLanguage(code);
  if (made[lang]) return made[lang];

  const french = lang === "fr" ? FR : null;
  const rules = new Intl.PluralRules(lang);
  const t = (text, values) => fill(french?.[text] ?? (typeof text === "string" ? text.split("##")[0] : text), values);

  t.lang = lang;
  t.locale = LOCALES[lang];
  t.num = (value) => Number(value ?? 0).toLocaleString(LOCALES[lang]);
  /** French counts 0 as one ("0 billet"), which Intl knows. The French entry is keyed by the plural. */
  t.n = (count, one, other, values) => {
    const forms = french?.[other] ?? [one, other];
    return fill(forms[rules.select(count) === "one" ? 0 : 1], { count: t.num(count), ...values });
  };
  /** A date in the event time zone, in a dayjs format. */
  t.date = (value, format = "ddd D MMM YYYY, HH:mm") => eventTime(value).locale(lang).format(format);
  /** "Wed 2 Dec 2026, 16:00 to 23:00", with the day repeated when it ends on another one. */
  t.range = (start, end) => {
    const sameDay = eventTime(start).isSame(eventTime(end), "day");
    return sameDay
      ? t("{start} to {end}", { start: t.date(start), end: t.date(end, "HH:mm") })
      : t("{start} until {end}", { start: t.date(start), end: t.date(end) });
  };
  /** A moment on the reader's own clock, "2 Dec, 16:00", for logs such as when an SMS arrived. */
  t.moment = (value) => dayjs(value).locale(lang).format("D MMM, HH:mm");

  made[lang] = t;
  return t;
}
