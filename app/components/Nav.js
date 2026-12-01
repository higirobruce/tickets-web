"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bars3Icon, XMarkIcon } from "@heroicons/react/24/outline";
import { clearSession, getSession, onSessionChange } from "../lib/session";
import Logo from "./Logo";
import AccountMenu, { AccountSection } from "./AccountMenu";

/**
 * Each account sees what is its own. Only visitors get the public list of events; the platform admin gets
 * the management links, organisers only their events, gate staff only the scanner, agents only their desk.
 */
function linksFor(user) {
  const events = { href: "/#events", label: "Events", button: true };
  if (!user) return [events, { href: "/admin", label: "Log in" }, { href: "/signup", label: "Sell tickets" }];
  const scan = { href: "/scan", label: "Scan" };
  if (user.role === "staff") return [scan];
  const desk = { href: "/agent", label: "Merchant payments" };
  if (user.role === "agent") return [desk];
  if (user.role !== "admin") return [{ href: "/organiser", label: "My events" }, scan];
  return [
    { href: "/organiser", label: "All events" },
    { href: "/admin/platform", label: "Platform" },
    { href: "/admin/payments", label: "Payments" },
    { href: "/agent", label: "Merchant" },
    scan,
  ];
}

/** The width each set of links needs for one row; narrower screens get the disclosure menu. */
function layoutFor(user) {
  if (!user) return { row: "hidden sm:flex", toggle: "sm:hidden" };
  if (user.role !== "admin") return { row: "hidden md:flex", toggle: "md:hidden" };
  return { row: "hidden lg:flex", toggle: "lg:hidden" };
}

/** Site navigation: brand, the account's links and menu, with a disclosure menu on narrow screens. */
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

  const links = linksFor(user);
  const layout = layoutFor(user);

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
            ? "btn-primary"
            : "text-sm font-medium py-1 hover:text-brand aria-[current=page]:text-brand"}
        >
          {l.label}
        </Link>
      ))}
    </>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-mist bg-surface/95 backdrop-blur">
      <div className="page flex items-center justify-between h-16 sm:h-[72px]">
        <Link href="/" aria-label="TikEventz home">
          <Logo />
        </Link>
        <nav aria-label="Main" className={`${layout.row} items-center gap-7`}>
          {items}
          {user && <AccountMenu user={user} onLogout={logout} />}
        </nav>
        <button
          type="button"
          className={`${layout.toggle} p-2 -mr-2`}
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen(!open)}
        >
          {open ? <XMarkIcon className="w-6 h-6" /> : <Bars3Icon className="w-6 h-6" />}
        </button>
      </div>
      {open && (
        <nav aria-label="Main" className={`${layout.toggle} border-t border-mist`}>
          <div className="page py-4 flex flex-col items-start gap-3">
            {items}
            {user && <AccountSection user={user} onLogout={logout} onChoose={() => setOpen(false)} />}
          </div>
        </nav>
      )}
    </header>
  );
}
