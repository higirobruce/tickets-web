"use client";
import { authHeaders, clearSession } from "./session";
import { chosenLanguage, languageHeader } from "./i18n/language";
import { translator } from "./i18n/core";

/** Base URL of tickets-backend, baked in at build time. */
export const API_URL = process.env.NEXT_PUBLIC_TICKETS_BCKEND_URL;

/** What to show for a failed answer: the API words its own; the status line is always English. */
function failureMessage(res, failure) {
  const t = translator(chosenLanguage());
  return failure?.errorMessage || (t.lang === "en" && res.statusText) || t("Something went wrong");
}

/** fetch, with a message in the visitor's language when the server cannot be reached at all. */
export async function reach(input, init) {
  try {
    return await fetch(input, init);
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    const t = translator(chosenLanguage());
    throw Error(t("Could not reach TikEventz. Check your connection and try again."), { cause: err });
  }
}

async function request(method, path, body, { auth = true, headers: extra } = {}) {
  const headers = { ...(auth ? authHeaders() : { "Content-Type": "application/json", ...languageHeader() }), ...extra };
  const upload = typeof FormData !== "undefined" && body instanceof FormData;
  if (upload) delete headers["Content-Type"]; // the browser sets it, with the boundary between parts
  const res = await reach(`${API_URL}${path}`, {
    method,
    headers,
    body: body === undefined || upload ? body : JSON.stringify(body),
  });
  if (!res.ok) {
    const failure = await res.json().catch(() => null);
    const message = failureMessage(res, failure);
    if (res.status === 401 && auth) clearSession(failure?.accountBlocked ? message : undefined);
    throw Object.assign(Error(message), { status: res.status, data: failure });
  }
  return res.json();
}

/** A file from the API (a PDF, a picture) as a Blob; the token goes with the request, so it cannot be a plain link. */
async function fetchBlob(path, { method = "GET", body } = {}) {
  const res = await reach(`${API_URL}${path}`, { method, headers: authHeaders(), body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) {
    const failure = await res.json().catch(() => null);
    if (res.status === 401) clearSession(failure?.accountBlocked ? failure.errorMessage : undefined);
    throw Object.assign(Error(failureMessage(res, failure)), { status: res.status, data: failure });
  }
  return res.blob();
}

/**
 * Tiny API client. Every call attaches the staff token when one exists and throws with the API's message
 * on failure. A body is sent as JSON, except FormData, which carries files.
 */
export const api = {
  get: (path, opts) => request("GET", path, undefined, opts),
  post: (path, body, opts) => request("POST", path, body, opts),
  put: (path, body, opts) => request("PUT", path, body, opts),
  delete: (path, opts) => request("DELETE", path, undefined, opts),
  blob: fetchBlob,
};
