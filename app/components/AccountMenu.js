"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { displayName, initials } from "../lib/account";
import { useT } from "../lib/i18n/client";

function Badge({ user }) {
  return <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white">{initials(user)}</span>;
}

function Choices({ onLogout, onChoose }) {
  const t = useT();
  const row = "block w-full rounded-[var(--radius-control)] px-3 py-2 text-left text-sm font-medium hover:bg-brand-soft hover:text-brand cursor-pointer";
  return (
    <>
      <Link href="/profile" className={row} onClick={onChoose}>{t("My profile")}</Link>
      <button type="button" className={row} onClick={onLogout}>{t("Log out")}</button>
    </>
  );
}

function Identity({ user }) {
  const t = useT();
  return (
    <div className="min-w-0">
      <div className="truncate text-sm font-medium">{displayName(user) || t("My account")}</div>
      <div className="truncate text-xs text-ink-soft">{user.email}</div>
    </div>
  );
}

/** The logged-in account in the navbar: its name, opening the account's choices. */
export default function AccountMenu({ user, onLogout }) {
  const t = useT();
  const name = displayName(user) || t("My account");
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const outside = (e) => { if (!root.current.contains(e.target)) setOpen(false); };
    const escape = (e) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      root.current.querySelector("button").focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label={t("Account: {name}", { name })}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 ring-1 ring-inset ring-brand/30 hover:bg-brand-soft cursor-pointer"
      >
        <Badge user={user} />
        {/* Only the initials where the menu needs the room; the button is still named. */}
        <span className="hidden max-w-36 truncate text-sm font-medium xl:block">{name}</span>
        <ChevronDownIcon aria-hidden="true" className={`size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div id="account-menu" className="card absolute right-0 mt-2 w-64 p-2 shadow-lg">
          <div className="mb-1 border-b border-mist px-3 pb-2 pt-1">
            <Identity user={user} />
          </div>
          <Choices onLogout={onLogout} onChoose={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

/** The same account and choices, laid out flat inside the phone menu. */
export function AccountSection({ user, onLogout, onChoose }) {
  return (
    <div className="w-full space-y-1 border-t border-mist pt-3">
      <div className="flex items-center gap-3 pb-1">
        <Badge user={user} />
        <Identity user={user} />
      </div>
      <div className="-mx-3">
        <Choices onLogout={onLogout} onChoose={onChoose} />
      </div>
    </div>
  );
}
