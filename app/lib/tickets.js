/** What people read and type: "K7QM-3FXD" as in the SMS, or the number of a ticket sold before codes. */
export const ticketRef = (ticket) =>
  ticket.code ? `${ticket.code.slice(0, 4)}-${ticket.code.slice(4)}` : String(ticket.number);

/** A ticket's page, named by what its holder has: the code, never the database id. */
export const ticketPath = (ticket) => `/tickets/${ticket.code || ticket.number}`;

/**
 * How many people a ticket admits and how many have come in, for a ticket in the organiser's list: what
 * the package admits now, else one. A used ticket counts as all of them in.
 */
export function entryOf(ticket, event) {
  const id = ticket.ticketPackage?._id;
  const live = id ? (event?.packages || []).find((p) => p._id === id) : null;
  const n = live ? live.admits : ticket.ticketPackage?.admits;
  const admits = Number.isInteger(n) && n > 1 ? n : 1;
  const entered = ticket.status === "consumed" ? admits : Math.min(Number(ticket.admitted) || 0, admits);
  return { admits, entered };
}
