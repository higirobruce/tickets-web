"use client";
import Link from "next/link";
import Message from "@/app/components/Message";
import NoAccess from "@/app/components/NoAccess";
import Sales from "@/app/components/sales/Records";
import useUser from "@/app/hooks/useUser";
import { can, isPlatform } from "@/app/lib/rights";
import { useT } from "@/app/lib/i18n/client";

/** Where the platform admin keeps the merchant codes buyers pay to and the points of sale agents work at, each for an organiser. */
export default function MerchantsPage() {
  const t = useT();
  const user = useUser();

  if (user === undefined) return null;
  if (user?.role === "platform" && !can(user, "merchants.view")) return <NoAccess user={user} />;
  if (!isPlatform(user)) {
    return (
      <Message title={t("Admins only")} text={t("Merchants and points of sale are managed by platform admins.")}>
        <Link href={user ? "/organiser" : "/admin"} className="btn-primary">{user ? t("My events") : t("Log in")}</Link>
      </Message>
    );
  }
  return (
    <main className="page py-9 space-y-8">
      <div className="space-y-1">
        <h1 className="page-title">{t("Merchants")}</h1>
        <p className="text-sm text-ink-soft">
          {can(user, "team.view")
            ? t("The merchant codes buyers pay to, and the points of sale your agents work at, each for one organiser. Give them to agents on the {page} page.", { page: <Link href="/organiser/staff" className="link">{t("Team")}</Link> })
            : t("The merchant codes buyers pay to, and the points of sale your agents work at, each for one organiser.")}
        </p>
      </div>
      <Sales base="/admin" manages={can(user, "merchants.manage")} />
    </main>
  );
}
