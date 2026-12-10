import { msg } from "./i18n/core";

export const displayName = (user) => [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.email || "";

/** One or two letters for the round badge beside the name. */
export const initials = (user) =>
  ([user?.firstName, user?.lastName].filter(Boolean).map((part) => part[0]).join("") || user?.email?.[0] || "?").toUpperCase();

export const ROLE_LABELS = { admin: msg("Platform admin"), organiser: msg("Organiser"), platform: msg("Platform user"), member: msg("User"), staff: msg("Gate staff"), agent: msg("Sales agent") };
