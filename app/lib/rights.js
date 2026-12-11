import { msg } from "./i18n/core";

/**
 * What a platform user may do. The server decides every request (tickets-backend/services/rights); this
 * only keeps off the screen what it would refuse.
 */
export const isFullAdmin = (user) => Boolean(user) && (!user.role || user.role === "admin");

/** Works for the platform: a full admin, or a platform user. */
export const isPlatform = (user) => isFullAdmin(user) || user?.role === "platform";

/** For what only the platform's own people have: full admins hold every right, platform users theirs. */
export const can = (user, right) => isFullAdmin(user) || (user?.role === "platform" && Boolean(user.rights?.includes(right)));

/** Works for one organiser, with the rights that organiser gave. */
export const isMember = (user) => user?.role === "member";

/** For screens organisers share: only a platform user, or an organiser's member, is held to a list of rights. */
export const may = (user, right) => Boolean(user) && (!(user.role === "platform" || user.role === "member") || Boolean(user.rights?.includes(right)));

/** The areas given as no access, view or manage. */
export const AREAS = [
  { id: "organisers", name: msg("Organisers and overview"), view: msg("List and counts"), manage: msg("Approve, activate and deactivate organisers, and correct their names") },
  { id: "events", name: msg("Events"), view: msg("Events, packages and sales counts"), manage: msg("Create, edit, postpone and cancel events, and make staff badges") },
  { id: "attendees", name: msg("Attendees"), view: msg("Buyers' names, phones and emails, and the export"), manage: msg("Send a ticket's SMS or email again") },
  { id: "payments", name: msg("Payments"), view: msg("Payment list and export"), manage: msg("Check a stuck payment again or release it") },
  { id: "team", name: msg("Gate staff and agents"), view: msg("See the list"), manage: msg("Add, edit and remove them. Gate staff also need the scanning switch, agents the merchant payments switch.") },
  { id: "merchants", name: msg("Merchants and points of sale"), view: msg("See the lists"), manage: msg("Add, edit and delete them") },
];

/** The rights that are either given or not. */
export const SWITCHES = [
  { id: "revenue", name: msg("See revenue figures"), hint: msg("Money totals and the amounts buyers paid") },
  { id: "complimentary", name: msg("Issue and print complimentary tickets"), hint: msg("Free tickets for guests, press and sponsors") },
  { id: "messages", name: msg("Message all ticket holders"), hint: msg("One SMS to every buyer of an event") },
  { id: "desk", name: msg("Confirm merchant payments"), hint: msg("Confirming a payment issues its tickets") },
  { id: "scan", name: msg("Scan tickets at the gate"), hint: msg("Admit tickets and staff badges") },
];

/** What an organiser can give their own people: their events, gate staff, and their points of sale and merchants. */
export const MEMBER_AREAS = [
  AREAS[1],
  AREAS[2],
  { id: "team", name: msg("Gate staff and agents"), view: msg("See the list"), manage: msg("Add, edit and remove gate staff and agents. Gate staff also need the scanning switch, agents the points of sale and merchants access.") },
  { id: "merchants", name: msg("Points of sale and merchants"), view: msg("See your points of sale and merchant codes"), manage: msg("Add, edit and delete them") },
];
export const MEMBER_SWITCHES = SWITCHES.filter((s) => ["revenue", "complimentary", "messages", "scan"].includes(s.id));

/** What an area or a switch is called depends on who it is given to. */
export const optionsFor = (kind) => (kind === "member" ? { areas: MEMBER_AREAS, switches: MEMBER_SWITCHES } : { areas: AREAS, switches: SWITCHES });

/** What a right is no use without, as the server has it. */
const NEEDS = {
  "organisers.manage": ["organisers.view"],
  "events.manage": ["events.view"],
  "attendees.view": ["events.view"],
  "attendees.manage": ["attendees.view"],
  "payments.manage": ["payments.view"],
  "team.manage": ["team.view"],
  "merchants.manage": ["merchants.view"],
  complimentary: ["attendees.view"],
  messages: ["events.view"],
};

const needsOf = (right) => (NEEDS[right] || []).flatMap((needed) => [needed, ...needsOf(needed)]);

/** The list with `right` and what it needs. */
export const withRight = (rights, right) => [...new Set([...rights, right, ...needsOf(right)])];

/** The list without `right` and whatever needed it. */
export const withoutRight = (rights, right) => rights.filter((r) => r !== right && !needsOf(r).includes(right));

export const levelOf = (rights, area) => (rights.includes(`${area}.manage`) ? "manage" : rights.includes(`${area}.view`) ? "view" : "none");

/** An area set to "none", "view" or "manage". */
export function withLevel(rights, area, level) {
  if (level === "manage") return withRight(rights, `${area}.manage`);
  if (level === "view") return withRight(withoutRight(rights, `${area}.manage`), `${area}.view`);
  return withoutRight(rights, `${area}.view`);
}

/** Starting points: they fill in the choices, which can then be changed. */
export const PRESETS = [
  { id: "finance", name: msg("Finance"), rights: ["organisers.view", "events.view", "payments.view", "payments.manage", "merchants.view", "revenue"] },
  { id: "support", name: msg("Support"), rights: ["events.view", "attendees.view", "attendees.manage", "payments.view"] },
  { id: "events", name: msg("Event manager"), rights: ["events.view", "events.manage", "attendees.view", "team.view", "team.manage", "scan", "complimentary", "messages"] },
];

/** Starting points for an organiser's own people. */
export const MEMBER_PRESETS = [
  { id: "view", name: msg("View only"), rights: ["events.view", "attendees.view"] },
  { id: "events", name: msg("Event manager"), rights: ["events.view", "events.manage", "attendees.view", "attendees.manage", "complimentary", "messages"] },
  { id: "gate", name: msg("Gate supervisor"), rights: ["events.view", "scan", "team.view", "team.manage"] },
  { id: "sales", name: msg("Sales manager"), rights: ["events.view", "attendees.view", "team.view", "team.manage", "merchants.view", "merchants.manage"] },
];

/** A person's rights in a few words: "Events: view", "See revenue figures". `kind` is "member" for an organiser's own people. */
export function summary(t, rights, kind) {
  const { areas, switches } = optionsFor(kind);
  return [
    ...areas.filter((a) => levelOf(rights, a.id) !== "none").map((a) => t(levelOf(rights, a.id) === "manage" ? msg("{area}: manage") : msg("{area}: view"), { area: t(a.name) })),
    ...switches.filter((s) => rights.includes(s.id)).map((s) => t(s.name)),
  ];
}
