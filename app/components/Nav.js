"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bars3Icon, XMarkIcon } from "@heroicons/react/24/outline";
import { clearSession, getSession, onSessionChange } from "../lib/session";
import Logo from "./Logo";

/** Site navigation: brand, event link, and session-aware actions, with a disclosure menu on phones. */
export default function Nav() {
  const [user, setUser] = useState(null);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const read = () => setUser(getSession()?.user || null);
    read();
    return onSessionChange(read);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  const links = user
    ? [
        { href: "/#events", label: "Events", button: true },
        ...(user.role !== "staff" ? [{ href: "/organiser", label: "My events" }] : []),
        ...(user.role === "admin" ? [
              { href: "/admin/platform", label: "Platform" },
              { href: "/admin/payments", label: "Payments" },
            ] : []),
        { href: "/scan", label: "Scan" },
      ]
    : [
        { href: "/#events", label: "Events", button: true },
        { href: "/admin", label: "Log in" },
        { href: "/signup", label: "Sell tickets" },
      ];

  function logout() {
    clearSession();
    router.push("/");
  }

  const current = (href) => {
    const page = href.split("#")[0];
    return page === "/" || page === "/admin" ? pathname === page : pathname.startsWith(page);
  };

  const items = (
    <>
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          onClick={() => setOpen(false)} // a link to a section of this page does not change the path
          aria-current={current(l.href) ? "page" : undefined}
          className={l.button
            ? "btn-primary self-start sm:self-auto"
            : "text-sm font-medium py-1 hover:text-brand aria-[current=page]:text-brand"}
        >
          {l.label}
        </Link>
      ))}
      {user && (
        <button type="button" onClick={logout} className="btn-ghost btn-sm self-start sm:self-auto">
          Log out
        </button>
      )}
    </>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-mist bg-surface/95 backdrop-blur">
      <div className="page flex items-center justify-between h-16 sm:h-[72px]">
        <Link href="/" aria-label="TikEventz home">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden sm:flex items-center gap-7">{items}</nav>
        <button
          type="button"
          className="sm:hidden p-2 -mr-2"
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen(!open)}
        >
          {open ? <XMarkIcon className="w-6 h-6" /> : <Bars3Icon className="w-6 h-6" />}
        </button>
      </div>
      {open && (
        <nav aria-label="Main" className="sm:hidden border-t border-mist">
          <div className="page py-4 flex flex-col gap-3">{items}</div>
        </nav>
      )}
    </header>
  );
}
