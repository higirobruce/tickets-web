import Tile from "./Tile";

const number = (value) => (value ?? 0).toLocaleString();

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
    return { id: pkg._id, title: pkg.title, currency, places: pkg.capacity, paid: 0, complimentary: 0, consumed: 0, revenue: 0, ...(found && { paid: found.paid, complimentary: found.complimentary, consumed: found.consumed, revenue: found.revenue }) };
  });
  return [...rows, ...[...figures.values()].map((p) => ({ ...p, id: key(p.title, p.currency), places: undefined }))];
}

function RevenueByPackage({ rows }) {
  const totals = rows.reduce((sum, r) => ({ ...sum, [r.currency]: (sum[r.currency] || 0) + r.revenue }), {});
  const sorted = [...rows].sort((a, b) => b.revenue - a.revenue);
  return (
    <section aria-label="Revenue by package" className="card px-5 py-5">
      <h2 className="text-base mb-4">Revenue by package</h2>
      <div className="space-y-4">
        {sorted.map((r) => {
          const share = r.revenue ? Math.round((r.revenue / totals[r.currency]) * 100) : 0;
          return (
            <div key={r.id}>
              <div className="flex justify-between gap-3 text-sm mb-1.5">
                <span className="min-w-0 break-words">{r.title}</span>
                <span className={`whitespace-nowrap font-semibold tabular-nums ${r.revenue ? "" : "text-muted"}`}>
                  {number(r.revenue)} {r.currency}{r.revenue ? ` · ${share}%` : ""}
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
  const most = Math.max(1, ...rows.map((r) => r.paid + r.complimentary));
  const width = (n) => ({ width: `${(n / most) * 100}%` });
  return (
    <section aria-label="Tickets by package" className="card px-5 py-5">
      <div className="mb-4 flex flex-wrap justify-between gap-2">
        <h2 className="text-base">Tickets by package</h2>
        <div className="flex gap-4 text-xs text-ink-soft">
          <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-brand" />Paid</span>
          <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-sm bg-gold" />Complimentary</span>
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
            <span className="text-right text-ink-soft tabular-nums" aria-label={`${r.paid} paid, ${r.complimentary} complimentary`}>{r.paid} + {r.complimentary}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The figures of one event: totals, revenue and tickets by package, and the same as a table. */
export default function EventOverview({ event, totals, byPackage }) {
  const revenue = totals.revenue || [];
  const rows = packageRows(event, byPackage);
  const checked = totals.tickets > 0 ? Math.round((totals.consumed / totals.tickets) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <Tile label="Paid tickets" value={number(totals.paid)} hint="Online or by merchant code" />
        <Tile label="Complimentary" value={number(totals.complimentary)} hint="Guests, press, sponsors" />
        {revenue.length === 0 ? (
          <Tile label="Revenue" value="0" hint="No paid tickets yet" />
        ) : (
          revenue.map((r) => (
            <Tile
              key={r.currency}
              label={revenue.length > 1 ? `Revenue (${r.currency})` : "Revenue"}
              value={<>{number(r.amount)} <span className="text-[15px] font-medium">{r.currency}</span></>}
              hint={`From ${number(r.tickets)} paid ticket${r.tickets === 1 ? "" : "s"}`}
            />
          ))
        )}
        <Tile label="Checked in" value={<><span>{number(totals.consumed)}</span> <span className="text-[15px] font-medium text-ink-soft">/ {number(totals.tickets)}</span></>}>
          <div role="progressbar" aria-label="Share of tickets checked in" aria-valuenow={checked} aria-valuemin={0} aria-valuemax={100} className="mt-1 h-1.5 overflow-hidden rounded-full bg-hair">
            <div className="h-full bg-brand" style={{ width: `${checked}%` }} />
          </div>
        </Tile>
        <Tile label="Not yet used" value={number(totals.pending)} hint="Expected at the gate" />
      </div>

      {rows.length > 0 && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <RevenueByPackage rows={rows} />
            <TicketsByPackage rows={rows} />
          </div>
          <div className="card overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Package</th>
                  <th className="num">Places</th>
                  <th className="num">Paid</th>
                  <th className="num">Free</th>
                  <th className="num">Checked in</th>
                  <th className="num">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.title}</td>
                    <td className="num">{typeof r.places === "number" ? number(r.places) : "—"}</td>
                    <td className="num">{number(r.paid)}</td>
                    <td className="num">{number(r.complimentary)}</td>
                    <td className="num">{number(r.consumed)}</td>
                    <td className="num font-semibold">{number(r.revenue)} {r.currency}</td>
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
