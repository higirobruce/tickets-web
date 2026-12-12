"use client";

import { chosenLanguage, languageHeader } from "./i18n/language";
import { translator } from "./i18n/core";

const KEY = "session";

/** The logged-in staff session: { token, user }. Lives in localStorage only. */
export function getSession() {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(KEY);
    const session = raw ? JSON.parse(raw) : null;
    return session?.token ? session : null;
  } catch {
    return null;
  }
}

const CHANGED = "session-changed";

function announce() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGED));
}

/** Subscribe to login/logout in this tab. Returns the unsubscribe function. */
export function onSessionChange(listener) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CHANGED, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener("storage", listener);
  };
}

export function setSession(session) {
  try {
    localStorage.setItem(KEY, JSON.stringify(session));
    localStorage.removeItem("user"); // pre-token sessions stored the raw user
  } catch {}
  announce();
}

const REASON = "signed-out-reason";

/** Why the server signed this browser out, if it said; read once by the login form. */
export function takeSignOutReason() {
  try {
    const reason = sessionStorage.getItem(REASON);
    sessionStorage.removeItem(REASON);
    return reason;
  } catch {
    return null;
  }
}

export function clearSession(reason) {
  try {
    if (reason) sessionStorage.setItem(REASON, reason);
    localStorage.removeItem(KEY);
    localStorage.removeItem("user");
  } catch {}
  announce();
}

/** Reads a platform user's, or an organiser's member's, rights, and whether an organiser is view only, again, so that menus and buttons follow what they hold now. */
export async function refreshRights() {
  const session = getSession();
  const kind = session?.user?.role;
  if (kind !== "platform" && kind !== "member" && kind !== "organiser") return;
  try {
    const res = await authFetch(`${process.env.NEXT_PUBLIC_TICKETS_BCKEND_URL}/users/me`);
    if (!res.ok) return;
    const { role, rights = [], viewOnly } = await res.json();
    const now = getSession();
    if (now?.token !== session.token) return; // logged out or in again meanwhile
    if (now.user.role !== role || (now.user.rights || []).join() !== rights.join() || Boolean(now.user.viewOnly) !== Boolean(viewOnly)) setSession({ ...now, user: { ...now.user, role, rights, viewOnly: Boolean(viewOnly) } });
  } catch {} // the server still decides each request
}

/** A platform user starts on the first page they were given. */
const PLATFORM_HOMES = [
  ["organisers.view", "/admin/platform"],
  ["events.view", "/organiser"],
  ["payments.view", "/admin/payments"],
  ["team.view", "/organiser/staff"],
  ["merchants.view", "/admin/merchants"],
  ["desk", "/agent"],
  ["scan", "/scan"],
];

/** An organiser's member starts on the first page they were given. */
const MEMBER_HOMES = [
  ["events.view", "/organiser"],
  ["team.view", "/organiser/staff"],
  ["scan", "/scan"],
];

/** Where a freshly logged-in user belongs. */
export function homeFor(user) {
  if (user?.role === "member") return MEMBER_HOMES.find(([right]) => user.rights?.includes(right))?.[1] || "/profile";
  if (user?.role === "platform") return PLATFORM_HOMES.find(([right]) => user.rights?.includes(right))?.[1] || "/profile";
  return user?.role === "staff" ? "/scan" : user?.role === "agent" ? "/agent" : "/organiser";
}

export function authHeaders() {
  const session = getSession();
  return {
    "Content-Type": "application/json",
    ...languageHeader(),
    ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
  };
}

/** Fetch that attaches the token and drops the session when the API says it is no longer valid. */
export async function authFetch(input, init = {}) {
  const res = await fetch(input, {
    ...init,
    headers: { ...authHeaders(), ...(init.headers || {}) },
  });
  if (res.status === 401) clearSession();
  return res;
}

/** authFetch that resolves to parsed JSON or throws with the API's message. */
export async function apiJson(input, init = {}) {
  const res = await authFetch(input, init);
  if (!res.ok) throw Error(await readError(res));
  return res.json();
}

/** The API's message, which it words in the language asked for; `fallback` is already translated. */
export async function readError(res, fallback) {
  const t = translator(chosenLanguage());
  try {
    const body = await res.json();
    return body?.errorMessage || fallback || t("Something went wrong");
  } catch {
    // The status line is always English.
    return (t.lang === "en" && res.statusText) || fallback || t("Something went wrong");
  }
}
