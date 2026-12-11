import { msg } from "./i18n/core";


/** The text of a QR or a typed code that names a staff badge: its link, its 12-character code, or its staff ID. */
export function looksLikeBadge(text) {
  const t = String(text).trim();
  if (/\/b\/[0-9A-Za-z]{12}(?:[/?#]|$)/.test(t)) return true;
  if (/^[A-Za-z0-9]{2,8}[-\s][A-Za-z]{3}[-\s]\d{4,}$/.test(t)) return true;
  const bare = t.replace(/[\s-]/g, "");
  return /^[0-9A-Za-z]{12}$/.test(bare) && /[A-Za-z]/.test(bare);
}

/** The roles and zones the server sets up by itself; anything an organiser typed is shown as typed. */
export const BADGE_ROLE_NAMES = [msg("Security"), msg("Media"), msg("Protocol"), msg("Promoters"), msg("Agents"), msg("Gate scanners")];
const DEFAULT_ZONES = [msg("All areas"), msg("Stage front"), msg("Press area"), msg("VIP"), msg("Backstage"), msg("Public areas"), msg("Ticket desks"), msg("Entry gates")];

/** The palette the server offers for a role, with a name each, so a colour is never only a colour. */
export const ROLE_COLOR_NAMES = {
  "#C62828": msg("Red"),
  "#E65100": msg("Orange"),
  "#F5A623": msg("Amber"),
  "#2E7D32": msg("Green"),
  "#00838F": msg("Teal"),
  "#1565C0": msg("Blue"),
  "#4527A0": msg("Purple"),
  "#AD1457": msg("Pink"),
  "#6D4C41": msg("Brown"),
  "#455A64": msg("Slate"),
  "#2D0A3F": msg("Plum"),
  "#212121": msg("Black"),
};

/** The text colour that reads on a band of this colour; the same rule as the server's. */
export function inkFor(color) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(String(color).slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? "#2D0A3F" : "#FFFFFF";
}

/** The server writes "In-house" for a person with no organisation. */
export const IN_HOUSE = msg("In-house");
export const orgName = (organisation, t) => (organisation === IN_HOUSE ? t(IN_HOUSE) : organisation);

export const zonesShown = (zones, t) => (zones || []).map((zone) => (DEFAULT_ZONES.includes(zone) ? t(zone) : zone)).join(", ");

/** Zones as typed, with a translated default name put back to the one the server keeps. */
export const zonesFromTyped = (text, t) =>
  String(text)
    .split(",")
    .map((zone) => zone.trim())
    .filter(Boolean)
    .map((zone) => DEFAULT_ZONES.find((known) => t(known).toLowerCase() === zone.toLowerCase()) || zone);

/** "Wed 2 Dec" for a badge. */
export const badgeDay = (date, t) => t.date(date, "ddd D MMM");

/** The CSV a person can fill in and send back. A BOM first, so Excel reads the accents. */
export const templateCsv = (t) =>
  // Example people, in a file whose headings and roles are translated. i18n-ignore
  `﻿${[t("full name"), t("role"), t("organisation")].join(",")}\nAline Uwase,${t("Security")},\nEric Ndayisenga,${t("Media")},Radio Isanganiro\nMarie Claire Niyonkuru,${t("Protocol")},${t("Ministry of Culture")}\n`;

/** Rows that went wrong, to fix and send again: the line, what was in it, and what was wrong. */
export function errorCsv(rows, t) {
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.filter((r) => r.error).map((r) => [r.line, r.fullName, r.roleLabel ? t(r.roleLabel) : r.roleText || "", orgName(r.organisation, t), r.error].map(cell).join(","));
  return `﻿${[t("line"), t("full name"), t("role"), t("organisation"), t("problem")].join(",")}\n${lines.join("\n")}\n`;
}

/** Saves text or a blob as a file the browser downloads. */
export function download(name, content, type = "text/csv;charset=utf-8") {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** The text of a chosen CSV file: UTF-8 when it is, else Windows-1252, which is what Excel saves in many countries. */
export async function readCsvFile(file) {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
