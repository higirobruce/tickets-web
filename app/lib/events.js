/** The lowest package price as text, or null when the event has no priced package. */
export function fromPrice(event) {
  const prices = (event.packages || []).map((p) => p.price).filter((p) => typeof p === "number");
  if (!prices.length) return null;
  const min = Math.min(...prices);
  const currency = event.packages.find((p) => p.price === min)?.currency || "BIF";
  return `${min.toLocaleString()} ${currency}`;
}

/**
 * Whether tickets can be bought, mirroring what the backend accepts:
 * "past" | "cancelled" | "no-tickets" | "sold-out" | "on-sale".
 */
export function saleState(event) {
  if (new Date(event.date) < new Date()) return "past";
  if (event.status === "cancelled") return "cancelled";
  const packages = event.packages || [];
  if (packages.length === 0) return "no-tickets";
  if (packages.every((p) => p.soldOut)) return "sold-out";
  return "on-sale";
}

const TICKET_STATUS = {
  pending: { label: "Valid", chip: "chip-ok" },
  consumed: { label: "Used", chip: "chip-muted" },
};

/** How a ticket's stored status reads to the person holding it or checking it. */
export const ticketStatus = (status) => TICKET_STATUS[status] || { label: status, chip: "chip-warn" };
