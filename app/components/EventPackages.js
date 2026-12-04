import Link from "next/link";
import { managePath, priceText } from "../lib/events";
import { packageRows } from "./EventOverview";

/** What is on sale for the event, and how much of each is left. Changes are made on the edit screen. */
export default function EventPackages({ event, byPackage }) {
  const packages = event.packages || [];
  // The server keeps a running count only where there is a limit; for the others, count the tickets issued.
  const issued = new Map(packageRows(event, byPackage).map((r) => [r.id, r.paid + r.complimentary]));
  return (
    <section aria-label="Packages" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">Ticket packages</h2>
        <Link href={`${managePath(event)}/edit`} className="btn-ghost btn-sm">Edit packages</Link>
      </div>
      {packages.length === 0 ? (
        <div className="card p-6 text-sm text-ink-soft">This event has no ticket packages yet.</div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr><th>Package</th><th className="num">Price</th><th className="num">Places</th><th className="num">Taken</th><th className="num">Left</th><th>On sale</th></tr>
            </thead>
            <tbody>
              {packages.map((p) => {
                const capped = typeof p.capacity === "number";
                return (
                  <tr key={p._id}>
                    <td className="font-medium">{p.title}</td>
                    <td className="num font-semibold">{priceText(p)}</td>
                    <td className="num">{capped ? p.capacity.toLocaleString() : "No limit"}</td>
                    <td className="num" title={capped ? "Sold, given free, or being paid for" : "Sold or given free"}>{((capped ? p.sold : issued.get(p._id)) ?? 0).toLocaleString()}</td>
                    <td className="num">{capped ? (p.remaining ?? 0).toLocaleString() : "—"}</td>
                    <td><span className={p.soldOut ? "chip-muted" : "chip-ok"}>{p.soldOut ? "Sold out" : "Yes"}</span></td>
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
