import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api";

/**
 * One page of a list the server pages and searches. Reloads when `query` (an object of the parameters
 * to send) changes, and every `refreshMs` when given. Nothing is fetched while `enabled` is false. The page on screen stays until the next arrives.
 * When the server says the page asked for is too far, the list moves to the last one.
 */
export default function useServerList(path, query, { refreshMs, onPage, enabled = true } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const latest = useRef(0);
  const key = JSON.stringify(query);

  const load = useCallback(() => {
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(JSON.parse(key))) if (value !== "" && value != null) params.set(name, value);
    const mine = ++latest.current;
    setLoading(true);
    return api.get(`${path}?${params}`)
      .then((res) => {
        if (mine !== latest.current) return;
        setData(res);
        setError(null);
        if (onPage && res.page !== JSON.parse(key).page) onPage(res.page);
      })
      .catch((err) => mine === latest.current && setError(`${err.message || err}`))
      .finally(() => mine === latest.current && setLoading(false));
  }, [path, key]);

  useEffect(() => {
    if (!enabled) return;
    load();
    if (!refreshMs) return;
    const timer = setInterval(load, refreshMs);
    return () => clearInterval(timer);
  }, [load, refreshMs, enabled]);

  return { data, error, loading, reload: load };
}
