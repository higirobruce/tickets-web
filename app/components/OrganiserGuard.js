"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import NoAccess from "./NoAccess";
import { may } from "../lib/rights";
import Admin from "../admin/page";
import { getSession, onSessionChange } from "../lib/session";
import AuthShell from "./AuthShell";
import Message from "./Message";
import { useT } from "../lib/i18n/client";

/** What a platform user needs for the page at this address. */
const rightFor = (path) =>
  path.startsWith("/organiser/staff") ? "team.view" : path.startsWith("/organiser/selling") ? "merchants.view" : /\/(new|edit|badges)$/.test(path) ? "events.manage" : "events.view";

/** Everything under /organiser needs an organiser or admin session, or a platform user given that page. */
export default function OrganiserGuard({ children }) {
  const t = useT();
  const pathname = usePathname();
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    const read = () => setUser(getSession()?.user || null);
    read();
    return onSessionChange(read);
  }, []);

  if (user === undefined) return null;
  if (!user) {
    return (
      <AuthShell>
        <Admin dashboard={false} onLogin={(u) => setUser(u)} />
      </AuthShell>
    );
  }
  if (user.role === "staff" || user.role === "agent") {
    const gate = user.role === "staff";
    return (
      <Message title={t("Organisers only")} text={gate ? t("Gate staff accounts do not manage events.") : t("Agent accounts do not manage events.")}>
        <Link href={gate ? "/scan" : "/agent"} className="btn-primary">{gate ? t("Scan tickets") : t("Merchant payments")}</Link>
      </Message>
    );
  }
  if (!may(user, rightFor(pathname))) return <NoAccess user={user} />;
  return <>{children}</>;
}
