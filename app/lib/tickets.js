/** What people read and type: "K7QM-3FXD" as in the SMS, or the number of a ticket sold before codes. */
export const ticketRef = (ticket) =>
  ticket.code ? `${ticket.code.slice(0, 4)}-${ticket.code.slice(4)}` : String(ticket.number);

/** A ticket's page, named by what its holder has: the code, never the database id. */
export const ticketPath = (ticket) => `/tickets/${ticket.code || ticket.number}`;
