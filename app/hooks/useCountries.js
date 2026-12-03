"use client";
import { useEffect, useState } from "react";
import { API_URL } from "../lib/api";

let known = null;

/**
 * The country codes this server can text, Burundi first when it is one of them. Until the server answers (or if it
 * cannot), just Burundi, so a form never waits on it.
 */
export default function useCountries() {
  const [countries, setCountries] = useState(known || ["257"]);
  useEffect(() => {
    if (known) return;
    let live = true;
    fetch(`${API_URL}/payments/countries`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!live || !Array.isArray(body?.countries) || !body.countries.length) return;
        known = body.countries;
        setCountries(known);
      })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  return countries;
}
