import { msg } from "./i18n/core";

/** What the platform pages say about an organiser account. */
export const STATUS = {
  pending: { label: msg("Pending"), chip: "chip-warn" },
  active: { label: msg("Active"), chip: "chip-ok" },
  deactivated: { label: msg("Deactivated"), chip: "chip-bad" },
};

export const statusOf = (account) => (STATUS[account?.status] ? account.status : "active");

export const nameOf = (account) => account.organisation || account.email;

export const revenueText = (revenue, t) =>
  revenue?.length ? revenue.map((r) => `${t.num(r.amount)} ${r.currency}`).join(" · ") : "—";

/** What deactivating this organiser will do, said before it is done. */
export function deactivationWarning(account, t) {
  const events = account.upcoming
    ? ` ${t.n(
        account.upcoming,
        "Their upcoming event goes off sale and off the public site. Tickets already sold stay valid, but only platform admins and platform gate staff can scan them.",
        "Their {count} upcoming events go off sale and off the public site. Tickets already sold stay valid, but only platform admins and platform gate staff can scan them."
      )}`
    : "";
  return `${t("They and their gate staff will be signed out and cannot log in.")}${events}`;
}
