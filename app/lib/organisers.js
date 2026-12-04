/** What the platform pages say about an organiser account. */
export const STATUS = {
  pending: { label: "Pending", chip: "chip-warn" },
  active: { label: "Active", chip: "chip-ok" },
  deactivated: { label: "Deactivated", chip: "chip-bad" },
};

export const statusOf = (account) => (STATUS[account?.status] ? account.status : "active");

export const nameOf = (account) => account.organisation || account.email;

export const revenueText = (revenue) =>
  revenue?.length ? revenue.map((r) => `${(r.amount ?? 0).toLocaleString()} ${r.currency}`).join(" · ") : "—";

/** What deactivating this organiser will do, said before it is done. */
export function deactivationWarning(account) {
  const events = account.upcoming
    ? ` Their ${account.upcoming === 1 ? "upcoming event goes" : `${account.upcoming} upcoming events go`} off sale and off the public site. Tickets already sold stay valid, but only platform admins and platform gate staff can scan them.`
    : "";
  return `They and their gate staff will be signed out and cannot log in.${events}`;
}
