import { msg } from "./i18n/core";

/** An event's page, and its organiser pages. Both are named by the slug; the id covers an event without one. */
export const eventPath = (event) => `/events/${event.slug || event._id}`;
export const managePath = (event) => `/organiser/events/${event.slug || event._id}`;

/** One package's price as text. */
export const priceText = (pkg, t) => (pkg.price === 0 ? t("Free") : `${t.num(pkg.price)} ${pkg.currency || "BIF"}`);

/** The lowest package price as text, or null when the event has no priced package. */
export function fromPrice(event, t) {
  const prices = (event.packages || []).map((p) => p.price).filter((p) => typeof p === "number");
  if (!prices.length) return null;
  const min = Math.min(...prices);
  const currency = event.packages.find((p) => p.price === min)?.currency || "BIF";
  return `${t.num(min)} ${currency}`;
}

/** How long an event saved without an end time is taken to last. The API uses the same. */
const DEFAULT_LENGTH = 6 * 60 * 60 * 1000;
export const endOf = (event) => new Date(event.endDate || new Date(event.date).getTime() + DEFAULT_LENGTH);

/**
 * An event follows its dates: "upcoming", "ongoing", then "ended". Only "postponed" and "cancelled"
 * are said by a person; any other stored status is ignored.
 */
export function eventState(event, now = new Date()) {
  if (event.status === "cancelled") return "cancelled";
  if (event.status === "postponed") return "postponed";
  if (now >= endOf(event)) return "ended";
  return now >= new Date(event.date) ? "ongoing" : "upcoming";
}

export const EVENT_STATES = {
  upcoming: { label: msg("Upcoming"), chip: "chip-ok" },
  ongoing: { label: msg("Ongoing"), chip: "chip-warn" },
  ended: { label: msg("Ended"), chip: "chip-muted" },
  postponed: { label: msg("Postponed"), chip: "chip-warn" },
  cancelled: { label: msg("Cancelled"), chip: "chip-bad" },
};

/** Behind us: its end has passed. A postponed event is still waiting for its new date. */
export const isOver = (event) => event.status !== "postponed" && endOf(event) <= new Date();

/**
 * Whether tickets can be bought, mirroring what the backend accepts:
 * "past" | "cancelled" | "postponed" | "no-tickets" | "sold-out" | "on-sale".
 */
export function saleState(event) {
  const state = eventState(event);
  if (state === "ended") return "past";
  if (state === "cancelled" || state === "postponed") return state;
  const packages = event.packages || [];
  if (packages.length === 0) return "no-tickets";
  if (packages.every((p) => p.soldOut)) return "sold-out";
  return "on-sale";
}

const TICKET_STATUS = {
  pending: { label: msg("Valid"), chip: "chip-ok" },
  consumed: { label: msg("Used"), chip: "chip-muted" },
  reversed: { label: msg("Reversed"), chip: "chip-bad" },
};

/** How a ticket's stored status reads to the person holding it or checking it. */
export const ticketStatus = (status) => TICKET_STATUS[status] || { label: status, chip: "chip-warn" };

/** The most tickets one order may hold. The API holds the same limit. */
export const MAX_TICKETS = 10;
