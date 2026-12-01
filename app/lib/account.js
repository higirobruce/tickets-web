export const displayName = (user) => [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.email || "My account";

/** One or two letters for the round badge beside the name. */
export const initials = (user) =>
  ([user?.firstName, user?.lastName].filter(Boolean).map((part) => part[0]).join("") || user?.email?.[0] || "?").toUpperCase();

export const ROLE_LABELS = { admin: "Platform admin", organiser: "Organiser", staff: "Gate staff", agent: "Sales agent" };
