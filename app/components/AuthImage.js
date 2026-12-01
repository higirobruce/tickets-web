"use client";
import { useEffect, useState } from "react";
import { api } from "../lib/api";

/**
 * A picture the API only gives to logged-in people (staff photos). It is fetched with the token and shown
 * from memory. `fallback` shows while it loads and when there is none.
 */
export default function AuthImage({ path, alt = "", className = "", fallback = null }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    let live = true;
    let url;
    setSrc(null);
    if (path) {
      api.blob(path).then((blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      }).catch(() => {});
    }
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);

  return src ? <img src={src} alt={alt} className={className} /> : fallback;
}
