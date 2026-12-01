"use client";
import { useEffect } from "react";

/**
 * Brings a section into view when the address names it. Needed after coming from another page:
 * the router looks for the section while the loading placeholder is still showing.
 */
export default function ScrollToHash({ id }) {
  useEffect(() => {
    if (window.location.hash !== `#${id}`) return;
    // After the router has done its own scrolling for this page.
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [id]);
  return null;
}
