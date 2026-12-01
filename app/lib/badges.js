import { eventTime } from "./format";

/** The text of a QR or a typed code that names a staff badge: its link, its 12-character code, or its staff ID. */
export function looksLikeBadge(text) {
  const t = String(text).trim();
  if (/\/b\/[0-9A-Za-z]{12}(?:[/?#]|$)/.test(t)) return true;
  if (/^[A-Za-z0-9]{2,8}[-\s][A-Za-z]{3}[-\s]\d{4,}$/.test(t)) return true;
  const bare = t.replace(/[\s-]/g, "");
  return /^[0-9A-Za-z]{12}$/.test(bare) && /[A-Za-z]/.test(bare);
}

/** "Wed 2 Dec" for a badge. */
export const badgeDay = (date) => eventTime(date).format("ddd D MMM");

/** The CSV a person can fill in and send back. A BOM first, so Excel reads the accents. */
export const TEMPLATE_CSV = "﻿full name,role,organisation\nAline Uwase,Security,\nEric Ndayisenga,Media,Radio Isanganiro\nMarie Claire Niyonkuru,Protocol,Ministry of Culture\n";

/** Rows that went wrong, to fix and send again: the line, what was in it, and what was wrong. */
export function errorCsv(rows) {
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.filter((r) => r.error).map((r) => [r.line, r.fullName, r.roleLabel || r.roleText || "", r.organisation, r.error].map(cell).join(","));
  return `﻿${["line", "full name", "role", "organisation", "problem"].join(",")}\n${lines.join("\n")}\n`;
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
