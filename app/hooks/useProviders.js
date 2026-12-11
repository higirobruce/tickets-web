"use client";
import { useEffect, useState } from "react";
import { API_URL } from "../lib/api";
import { readError } from "../lib/session";
import { chosenLanguage } from "../lib/i18n/language";
import { translator } from "../lib/i18n/core";

// One request per page load and event, shared by every component that asks. The merchant codes offered depend on the event.
const cache = new Map();

function loadProviders(eventId) {
  const key = eventId || "";
  if (!cache.has(key)) {
    cache.set(key, fetch(`${API_URL}/payments/providers${eventId ? `?event=${encodeURIComponent(eventId)}` : ""}`)
      .then(async (res) => {
        if (!res.ok) throw Error(await readError(res, translator(chosenLanguage())("Could not load payment methods")));
        return res.json();
      })
      .catch((err) => {
        cache.delete(key); // let a later mount try again
        throw err;
      }));
  }
  return cache.get(key);
}

/** The payment providers the backend has enabled, with the merchant codes for this event: { providers, loading, error }. */
export default function useProviders(eventId) {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let live = true;
    loadProviders(eventId)
      .then((list) => live && setProviders(Array.isArray(list) ? list : []))
      .catch((err) => live && setError(`${err.message || err}`))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [eventId]);

  return { providers, loading, error };
}
