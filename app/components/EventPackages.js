"use client";
import Link from "next/link";
import { useT } from "../lib/i18n/client";
import { managePath, priceText } from "../lib/events";
import { packageRows } from "./EventOverview";
import useUser from "../hooks/useUser";
import { may } from "../lib/rights";

/** What is on sale for the event, and how much of each is left. Changes are made on the edit screen. */
export default function EventPackages({ event, byPackage }) {
  const t = useT();
  const packages = event.packages || [];
  const user = useUser();
  // The server keeps a running count only where there is a limit; for the others, count the tickets issued.
  const issued = new Map(packageRows(event, byPackage).map((r) => [r.id, r.paid + r.complimentary]));
  return (
    <section aria-label={t("Packages")} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">{t("Ticket packages")}</h2>
        {may(user, "events.manage") && <Link href={`${managePath(event)}/edit`} className="btn-ghost btn-sm">{t("Edit packages")}</Link>}
      </div>
      {packages.length === 0 ? (
        <div className="card p-6 text-sm text-ink-soft">{t("This event has no ticket packages yet.")}</div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr><th>{t("Package")}</th><th className="num">{t("Price")}</th><th className="num">{t("Places")}</th><th className="num">{t("Taken")}</th><th className="num">{t("Left")}</th><th>{t("On sale")}</th></tr>
            </thead>
            <tbody>
              {packages.map((p) => {
                const capped = typeof p.capacity === "number";
                return (
                  <tr key={p._id}>
                    <td className="font-medium">
                      {p.title}
                      {p.admits > 1 && <span className="block text-xs font-normal text-muted">{t.n(p.admits, "Admits {count} person", "Admits {count} people")}</span>}
                    </td>
                    <td className="num font-semibold">{priceText(p, t)}</td>
                    <td className="num">{capped ? t.num(p.capacity) : t("No limit")}</td>
                    <td className="num" title={capped ? t("Sold, given free, or being paid for") : t("Sold or given free")}>{t.num(capped ? p.sold : issued.get(p._id))}</td>
                    <td className="num">{capped ? t.num(p.remaining) : "—"}</td>
                    <td><span className={p.soldOut ? "chip-muted" : "chip-ok"}>{p.soldOut ? t("Sold out") : t("Yes")}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
