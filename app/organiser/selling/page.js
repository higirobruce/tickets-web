"use client";
import Link from "next/link";
import Message from "@/app/components/Message";
import Sales from "@/app/components/sales/Records";
import useUser from "@/app/hooks/useUser";
import { may } from "@/app/lib/rights";
import { useT } from "@/app/lib/i18n/client";

/** An organiser's own points of sale and merchant codes: where buyers get their tickets, and who they pay. */
export default function SellingPage() {
  const t = useT();
  const user = useUser();

  if (user === undefined) return null;
  if (user?.role !== "organiser" && user?.role !== "member") {
    return (
      <Message title={t("Organisers only")} text={t("Each organiser keeps their own points of sale and merchants. Platform admins manage them on the Merchants page.")}>
        <Link href={user ? "/admin/merchants" : "/admin"} className="btn-primary">{user ? t("Merchants") : t("Log in")}</Link>
      </Message>
    );
  }
  return (
    <main className="page py-9 space-y-8">
      <div className="space-y-1">
        <h1 className="page-title">{t("Selling")}</h1>
        <p className="text-sm text-ink-soft">
          {t("The places where buyers get your tickets, and the merchant codes they pay to. They show on your events only. Add the agents who work there on the {page} page.", { page: <Link href="/organiser/staff" className="link">{t("Team")}</Link> })}
        </p>
        <p className="text-sm text-muted">{t("Buyers' money goes to your merchant codes, so check each code carefully.")}</p>
      </div>
      <Sales base="/organiser" manages={user.role === "organiser" || may(user, "merchants.manage")} />
    </main>
  );
}
