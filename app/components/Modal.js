"use client";
import { useEffect, useRef } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useT } from "../lib/i18n/client";

/** The open dialogs, the one on top last. Only that one answers the keyboard. */
const stack = [];
/** How the page scrolled before the first of them opened. */
let pageScroll = "";
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A dialog over the page: Escape or a click outside closes it, the page behind does not scroll, the Tab
 * key stays inside, and focus goes back to where it came from. `side` makes it a panel against the right
 * edge, so the list it was opened from stays in view. `footer` stays put while the content scrolls.
 */
export default function Modal({ title, subtitle, media, onClose, children, footer, wide = false, side = false }) {
  const t = useT();
  const panel = useRef(null);
  const close = useRef(null);
  // The newest onClose, which may depend on what has been typed since the dialog opened.
  const closing = useRef(onClose);
  closing.current = onClose;
  // Read before anything inside takes the focus.
  const opener = useRef(undefined);
  if (opener.current === undefined) opener.current = typeof document === "undefined" ? null : document.activeElement;

  useEffect(() => {
    const mine = {};
    if (!stack.length) pageScroll = document.body.style.overflow;
    stack.push(mine);
    document.body.style.overflow = "hidden";
    if (!panel.current.contains(document.activeElement)) close.current?.focus();
    const onKey = (e) => {
      if (stack[stack.length - 1] !== mine) return;
      if (e.key === "Escape") return closing.current();
      if (e.key !== "Tab") return;
      const items = [...panel.current.querySelectorAll(FOCUSABLE)];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const inside = panel.current.contains(document.activeElement);
      if (e.shiftKey && (!inside || document.activeElement === first)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      stack.splice(stack.indexOf(mine), 1);
      // Dialogs can close together, so the page scrolls again only once none is left.
      if (!stack.length) document.body.style.overflow = pageScroll;
      opener.current?.focus?.();
    };
  }, []);

  const frame = side ? "justify-end" : "items-end justify-center p-3 sm:items-center";
  const shape = side ? "drawer h-full max-w-lg sm:!rounded-r-none max-sm:!rounded-none" : `card max-h-[92vh] ${wide ? "max-w-2xl" : "max-w-md"}`;

  return (
    <div className={`fixed inset-0 z-50 !m-0 flex bg-night/60 ${frame}`} onMouseDown={(e) => e.target === e.currentTarget && closing.current()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={title} className={`flex w-full flex-col overflow-hidden bg-surface ${side ? "rounded-l-2xl" : ""} ${shape}`}>
        <div className={`flex items-start justify-between gap-3 px-5 pt-5 ${side ? "border-b border-hair pb-4 sm:px-6" : ""}`}>
          <div className="flex min-w-0 items-center gap-3">
            {media}
            <div className="min-w-0">
              <h2 className="font-display font-medium text-lg break-words">{title}</h2>
              {subtitle && <p className="text-sm text-ink-soft break-words">{subtitle}</p>}
            </div>
          </div>
          <button ref={close} type="button" aria-label={t("Close")} className="shrink-0 rounded-full p-1.5 text-ink-soft hover:bg-mist cursor-pointer" onClick={() => closing.current()}>
            <XMarkIcon className="size-5" aria-hidden="true" />
          </button>
        </div>
        <div className={`min-h-0 flex-1 overflow-y-auto space-y-4 px-5 pt-4 pb-5 ${side ? "sm:px-6" : ""}`}>{children}</div>
        {footer && <div className={`flex flex-wrap items-center justify-end gap-2 border-t border-hair bg-surface px-5 py-3.5 ${side ? "sm:px-6" : ""}`}>{footer}</div>}
      </div>
    </div>
  );
}
