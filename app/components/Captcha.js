"use client";
import { useEffect, useRef } from "react";
import { chosenLanguage } from "../lib/i18n/language";

/** Cloudflare Turnstile. Present only when the site is given a key, so sign-up is unchanged until then. */
export const CAPTCHA_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading = null;
const loadScript = () => {
  if (window.turnstile) return Promise.resolve();
  loading ||= new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = SCRIPT;
    el.async = true;
    el.onload = resolve;
    el.onerror = () => {
      loading = null;
      reject(new Error("Captcha did not load"));
    };
    document.head.appendChild(el);
  });
  return loading;
};

/**
 * `onToken` gets the token once the visitor passes, and null when it expires or fails. A token works only once,
 * so change `again` after a send to ask for a new one.
 */
export default function Captcha({ onToken, again }) {
  const box = useRef(null);
  const widget = useRef(null);
  const send = useRef(onToken);
  send.current = onToken;

  useEffect(() => {
    if (!CAPTCHA_SITE_KEY) return;
    let gone = false;
    loadScript()
      .then(() => {
        if (gone || !box.current) return;
        widget.current = window.turnstile.render(box.current, {
          sitekey: CAPTCHA_SITE_KEY,
          language: chosenLanguage() || "auto",
          callback: (token) => send.current(token),
          "expired-callback": () => send.current(null),
          "error-callback": () => send.current(null),
        });
      })
      .catch(() => send.current(null));
    return () => {
      gone = true;
      if (widget.current != null) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, []);

  useEffect(() => {
    if (widget.current != null) window.turnstile?.reset(widget.current);
  }, [again]);

  if (!CAPTCHA_SITE_KEY) return null;
  return <div ref={box} className="min-h-[65px]" />;
}
