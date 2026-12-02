/** The address trimmed and lowercased when it can be one (the same rule the server applies), otherwise null. */
export function validEmail(value) {
  const email = String(value ?? "").trim().toLowerCase();
  if (!email || email.length > 254 || /\s/.test(email) || email.includes("..")) return null;
  return /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)*\.[^@\s.]{2,}$/.test(email) ? email : null;
}

const COMMON = [
  "gmail.com", "yahoo.com", "yahoo.fr", "ymail.com", "hotmail.com", "hotmail.fr", "outlook.com", "outlook.fr", "live.com", "live.fr",
  "msn.com", "icloud.com", "me.com", "aol.com", "mail.com", "gmx.com", "protonmail.com", "proton.me", "yandex.com", "orange.fr", "free.fr",
];

function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length];
}

/** "jean@gmial.com" gives "jean@gmail.com": a well-known provider one or two slips away. Nothing for a domain that is right or unknown. */
export function suggestEmail(value) {
  const email = validEmail(value);
  if (!email) return null;
  const at = email.lastIndexOf("@");
  const domain = email.slice(at + 1);
  if (COMMON.includes(domain)) return null;
  let best = null;
  for (const known of COMMON) {
    const d = distance(domain, known);
    if (d <= 2 && (!best || d < best.d)) best = { known, d };
  }
  return best ? `${email.slice(0, at)}@${best.known}` : null;
}
