"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bars3Icon, ViewfinderCircleIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { clearSession, getSession, onSessionChange, refreshRights } from "../lib/session";
import { can, isPlatform, may } from "../lib/rights";
import Logo from "./Logo";
import AccountMenu, { AccountSection } from "./AccountMenu";
import LanguageSwitch from "./LanguageSwitch";
import { msg } from "../lib/i18n/core";
import { useT } from "../lib/i18n/client";

/**
 * Each account sees what is its own. Only visitors get the public list of events; the platform admin gets
 * the management links (a platform user only the ones they were given), organisers their events and team, gate staff only the scanner, agents only their
 * desk. `scan` adds the "Scan tickets" button. A link is current on its own page and, unless `exact`,
 * the pages below it; `also` names other places that belong to it.
 */
function menuFor(user) {
  if (!user) {
    return {
      links: [
        { href: "/#events", label: msg("Events"), button: true, exact: true },
        { href: "/admin", label: msg("Log in"), exact: true },
        { href: "/signup", label: msg("Sell tickets") },
      ],
    };
  }
  if (user.role === "staff") return { links: [], scan: true };
  if (user.role === "agent") return { links: [{ href: "/agent", label: msg("Merchant payments") }] };
  const events = { href: "/organiser", label: msg("Events"), exact: true, also: ["/organiser/events"] };
  const team = { href: "/organiser/staff", label: msg("Team") };
  const selling = { href: "/organiser/selling", label: msg("Selling") };
  if (user.role === "member") return { links: [may(user, "events.view") && events, may(user, "merchants.view") && selling, may(user, "team.view") && team].filter(Boolean), scan: may(user, "scan") };
  if (!isPlatform(user)) return { links: [events, selling, team], scan: true };
  const payments = can(user, "payments.view");
  return {
    links: [
      can(user, "organisers.view") && { href: "/admin/platform", label: msg("Overview") },
      can(user, "events.view") && events,
      // Merchant payments are reached from the Payments page, so they belong to it.
      payments && { href: "/admin/payments", label: msg("Payments"), also: ["/agent"] },
      !payments && can(user, "desk") && { href: "/agent", label: msg("Merchant payments") },
      can(user, "team.view") && team,
      can(user, "merchants.view") && { href: "/admin/merchants", label: msg("Merchants") },
    ].filter(Boolean),
    scan: can(user, "scan"),
  };
}

/**
 * The width each menu needs for one row; narrower screens get the disclosure menu. The longer menus need
 * more of it in French.
 */
function layoutFor(user, french) {
  const sm = { row: "hidden sm:flex", toggle: "sm:hidden" };
  const md = { row: "hidden md:flex", toggle: "md:hidden" };
  const lg = { row: "hidden lg:flex", toggle: "lg:hidden" };
  const xl = { row: "hidden xl:flex", toggle: "xl:hidden" };
  if (!user) return french ? md : sm;
  if (isPlatform(user)) return french ? xl : lg;
  return french && (user.role === "organiser" || user.role === "member") ? lg : md;
}

/** Site navigation: brand, the account's links and menu, with a disclosure menu on narrow screens. */
export default function Nav() {
  const t = useT();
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
  // A full admin may have changed what this person was given since they logged in.
  useEffect(() => { refreshRights(); }, [pathname]);

  const { links, scan } = menuFor(user);
  const layout = layoutFor(user, t.lang === "fr");

  function logout() {
    clearSession();
    router.push("/");
  }

  const under = (page) => pathname === page || pathname.startsWith(`${page}/`);
  const current = (l) => {
    const page = l.href.split("#")[0];
    return (l.exact ? pathname === page : under(page)) || (l.also || []).some(under);
  };

  // Visitors keep plain text links; a signed-in account gets pills, with the current one filled.
  const linkStyle = user
    ? "whitespace-nowrap rounded-lg px-2.5 2xl:px-3.5 py-2 text-sm font-medium hover:text-brand aria-[current=page]:bg-brand-soft aria-[current=page]:text-brand"
    : "whitespace-nowrap text-sm font-medium py-1 hover:text-brand aria-[current=page]:text-brand";

  const items = links.map((l) => (
    <Link
      key={l.href}
      href={l.href}
      onClick={() => setOpen(false)} // a link to a section of this page does not change the path
      aria-current={current(l) ? "page" : undefined}
      className={l.button ? "btn-primary" : linkStyle}
    >
      {t(l.label)}
    </Link>
  ));

  const scanButton = scan && (
    <Link href="/scan" onClick={() => setOpen(false)} aria-current={under("/scan") ? "page" : undefined} className="btn-gold">
      <ViewfinderCircleIcon aria-hidden="true" className="size-5" />
      {t("Scan tickets")}
    </Link>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-mist bg-surface/95 backdrop-blur">
      <div className="page flex items-center justify-between gap-8 h-16 sm:h-[72px]">
        <Link href="/" aria-label={t("TikEventz home")} className="shrink-0">
          <Logo />
        </Link>
        <nav aria-label={t("Main")} className={`${layout.row} items-center ${user ? "flex-1 gap-1" : "ml-auto gap-7"}`}>
          {items}
          {user && (
            <div className="ml-auto flex items-center gap-4">
              {scanButton}
              <AccountMenu user={user} onLogout={logout} />
            </div>
          )}
        </nav>
        {/* In the header itself, so that someone who cannot read the page finds it without opening a menu. */}
        <div className="-ml-4 flex items-center gap-3 max-sm:ml-auto">
          <LanguageSwitch />
          <button
            type="button"
            className={`${layout.toggle} p-2 -mr-2`}
            aria-expanded={open}
            aria-label={open ? t("Close menu") : t("Open menu")}
            onClick={() => setOpen(!open)}
          >
            {open ? <XMarkIcon className="w-6 h-6" /> : <Bars3Icon className="w-6 h-6" />}
          </button>
        </div>
      </div>
      {user?.viewOnly && (
        <div role="status" className="border-t border-mist bg-warn-soft text-sm text-warn">
          <div className="page py-1.5">{t("View only: you can look at everything, but you cannot change anything.")}</div>
        </div>
      )}
      {open && (
        <nav aria-label={t("Main")} className={`${layout.toggle} border-t border-mist`}>
          <div className="page py-4 flex flex-col items-start gap-3">
            {items}
            {scanButton}
            {user && <AccountSection user={user} onLogout={logout} onChoose={() => setOpen(false)} />}
          </div>
        </nav>
      )}
    </header>
  );
}
