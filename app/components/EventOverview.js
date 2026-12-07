"use client";
import Tile from "./Tile";
import { useT } from "../lib/i18n/client";

/**
 * One row per package of the event, in its order, with that package's ticket figures. Tickets of a
 * package since renamed or removed keep a row of their own.
 */
export function packageRows(event, byPackage) {
  const key = (title, currency) => `${title}\u0000${currency}`;
  const figures = new Map(byPackage.map((p) => [key(p.title, p.currency), p]));
  const rows = (event.packages || []).map((pkg) => {
    const currency = pkg.currency || "BIF";
    const found = figures.get(key(pkg.title, currency));
    figures.delete(key(pkg.title, currency));
    return { id: pkg._id, title: pkg.title, currency, places: pkg.capacity, paid: 0, complimentary: 0, consumed: 0, revenue: 0, ...(found && { paid: found.paid, complimentary: found.complimentary, consumed: found.consumed, revenue: found.revenue, ...(typeof found.seats === "number" && { seats: found.seats, entered: found.entered }) }) };
  });
  return [...rows, ...[...figures.values()].map((p) => ({ ...p, id: key(p.title, p.currency), places: undefined }))];
}

function RevenueByPackage({ rows }) {
  const t = useT();
  const totals = rows.reduce((sum, r) => ({ ...sum, [r.currency]: (sum[r.currency] || 0) + r.revenue }), {});
  const sorted = [...rows].sort((a, b) => b.revenue - a.revenue);
  return (
    <section aria-label={t("Revenue by package")} className="card px-5 py-5">
      <h2 className="text-base mb-4">{t("Revenue by package")}</h2>
      <div className="space-y-4">
        {sorted.map((r) => {
          const share = r.revenue ? Math.round((r.revenue / totals[r.currency]) * 100) : 0;
          return (
            <div key={r.id}>
              <div className="flex justify-between gap-3 text-sm mb-1.5">
                <span className="min-w-0 break-words">{r.title}</span>
                <span className={`whitespace-nowrap font-semibold tabular-nums ${r.revenue ? "" : "text-muted"}`}>
                  {t.num(r.revenue)} {r.currency}{r.revenue ? ` · ${share}%` : ""}
                </span>
              </div>
              <div aria-hidden="true" className="h-3.5 rounded-full bg-hair">
                {share > 0 && <div className="h-full rounded-full bg-brand" style={{ width: `${share}%` }} />}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function TicketsByPackage({ rows }) {
  const t = useT();
  const most = Math.max(1, ...rows.map((r) => r.paid + r.complimentary));
  const width = (n) => ({ width: `${(n / most) * 100}%` });
  return (
    <section aria-label={t("Tickets by package")} className="card px-5 py-5">
      <div className="mb-4 flex flex-wrap justify-between gap-2">
        <h2 className="text-base">{t("Tickets by package")}</h2>
        <div className="flex gap-4 text-xs text-ink-soft">
          <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-brand" />{t("Paid")}</span>
          <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-gold" />{t("Complimentary")}</span>
        </div>
      </div>
      <div className="space-y-4">
        {rows.map((r) => (
          <div key={r.id} className="grid grid-cols-[5.5rem_1fr_4rem] items-center gap-3 text-sm">
            <span className="min-w-0 break-words">{r.title}</span>
            <div aria-hidden="true" className={`flex h-3.5 gap-0.5 rounded ${r.paid + r.complimentary ? "" : "bg-hair"}`}>
              {r.paid > 0 && <div className="rounded bg-brand" style={width(r.paid)} />}
              {r.complimentary > 0 && <div className="rounded bg-gold" style={width(r.complimentary)} />}
            </div>
            <span className="text-right text-ink-soft tabular-nums" aria-label={t("{paid} paid, {free} complimentary", { paid: r.paid, free: r.complimentary })}>{r.paid} + {r.complimentary}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The figures of one event: totals, revenue and tickets by package, and the same as a table. */
export default function EventOverview({ event, totals, byPackage }) {
  const t = useT();
  // The server leaves money out altogether for someone not given it, which is not the same as none sold.
  const money = totals.revenue !== undefined;
  const revenue = totals.revenue || [];
  const rows = packageRows(event, byPackage);
  // With tickets that admit several people the server also counts people, and then people are what is shown.
  const people = typeof totals.seats === "number";
  const inCount = people ? totals.entered : totals.consumed;
  const inOf = people ? totals.seats : totals.tickets;
  const checked = inOf > 0 ? Math.round((inCount / inOf) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className={`grid grid-cols-2 gap-4 ${money ? "md:grid-cols-3 lg:grid-cols-5" : "md:grid-cols-4"}`}>
        <Tile label={t("Paid tickets")} value={t.num(totals.paid)} hint={t("Online or by merchant code")} />
        <Tile label={t("Complimentary")} value={t.num(totals.complimentary)} hint={t("Guests, press, sponsors")} />
        {!money ? null : revenue.length === 0 ? (
          <Tile label={t("Revenue")} value="0" hint={t("No paid tickets yet")} className="col-span-2 md:col-span-1" />
        ) : (
          revenue.map((r) => (
            <Tile
              key={r.currency}
              className="col-span-2 md:col-span-1" // or a large figure breaks in the middle on a phone
              label={revenue.length > 1 ? t("Revenue ({currency})", { currency: r.currency }) : t("Revenue")}
              value={<>{t.num(r.amount)} <span className="text-[15px] font-medium">{r.currency}</span></>}
              hint={t.n(r.tickets, "From {count} paid ticket", "From {count} paid tickets")}
            />
          ))
        )}
        <Tile label={t("Checked in")} value={<><span>{t.num(inCount)}</span> <span className="text-[15px] font-medium text-ink-soft">/ {t.num(inOf)}</span></>} hint={people ? t("People, counting every seat") : undefined}>
          <div role="progressbar" aria-label={people ? t("Share of people checked in") : t("Share of tickets checked in")} aria-valuenow={checked} aria-valuemin={0} aria-valuemax={100} className="mt-1 h-1.5 overflow-hidden rounded-full bg-hair">
            <div className="h-full bg-brand" style={{ width: `${checked}%` }} />
          </div>
        </Tile>
        <Tile label={t("Not yet used")} value={t.num(people ? totals.seats - totals.entered : totals.pending)} hint={people ? t("People expected at the gate") : t("Expected at the gate")} />
      </div>

      {rows.length > 0 && (
        <>
          <div className={`grid gap-4 ${money ? "lg:grid-cols-2" : ""}`}>
            {money && <RevenueByPackage rows={rows} />}
            <TicketsByPackage rows={rows} />
          </div>
          <div className="card overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("Package")}</th>
                  <th className="num">{t("Places")}</th>
                  <th className="num">{t("Paid")}</th>
                  <th className="num">{t("Free")}</th>
                  <th className="num">{t("Checked in")}</th>
                  {money && <th className="num">{t("Revenue")}</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.title}</td>
                    <td className="num">{typeof r.places === "number" ? t.num(r.places) : "—"}</td>
                    <td className="num">{t.num(r.paid)}</td>
                    <td className="num">{t.num(r.complimentary)}</td>
                    <td className="num">{typeof r.seats === "number" ? <>{t.num(r.entered)} <span className="text-ink-soft">/ {t.num(r.seats)}</span></> : t.num(r.consumed)}</td>
                    {money && <td className="num font-semibold">{t.num(r.revenue)} {r.currency}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
