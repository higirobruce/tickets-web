"use client";
import { ChevronRightIcon } from "@heroicons/react/24/outline";

/**
 * A list whose rows open on a click. On a wide screen it reads as columns under headings; below that each
 * row is a block with the same parts labelled, so nothing is off to the side on a phone.
 *
 * `lead` ({ head, media, title, under }) names the row; `columns` are { head, cell, wide }. `grid` holds the
 * wide screen's columns and `stack` the in-between ones, both written out in full so Tailwind sees them.
 * Without `onOpen` the rows are only to be read.
 */
export default function RowList({ rows, lead, columns, grid, stack = "grid-cols-2 sm:grid-cols-3", nameOf, openLabel, onOpen, dim, flush = false }) {
  return (
    <div className={flush ? "overflow-hidden rounded-[var(--radius-control)] ring-1 ring-hair" : "card overflow-hidden"}>
      <div aria-hidden="true" className={`hidden gap-x-5 border-b border-hair bg-head px-5 py-3 text-xs font-medium text-muted lg:grid ${grid}`}>
        <span>{lead.head}</span>
        {columns.map((c) => <span key={c.head}>{c.head}</span>)}
      </div>
      <div className="divide-y divide-hair">
        {rows.map((row) => (
          <article key={row._id} aria-label={nameOf(row)} className={`relative grid gap-x-5 gap-y-3 px-4 py-4 text-sm hover:bg-head sm:px-5 lg:items-center ${stack} ${grid} ${dim?.(row) ? "text-muted" : ""}`}>
            <div className="col-span-full flex min-w-0 items-center gap-3 pr-7 lg:col-span-1 lg:pr-0">
              {lead.media?.(row)}
              <div className="min-w-0">
                {/* The button stretches over the whole row, so any part of it opens the row. */}
                {onOpen ? (
                  <button type="button" aria-label={openLabel(row)} onClick={() => onOpen(row)} className="block max-w-full truncate text-left font-semibold cursor-pointer after:absolute after:inset-0">{lead.title(row)}</button>
                ) : (
                  <div className="truncate font-semibold">{lead.title(row)}</div>
                )}
                {lead.under?.(row)}
              </div>
            </div>
            {columns.map((c) => (
              <div key={c.head} className={`min-w-0 ${c.wide ? "col-span-full lg:col-span-1" : ""}`}>
                <div className="mb-1 text-xs text-muted lg:sr-only">{c.head}</div>
                {c.cell(row)}
              </div>
            ))}
            {onOpen ? <ChevronRightIcon aria-hidden="true" className="absolute right-4 top-6 size-5 text-muted lg:static" /> : <span className="hidden lg:block" />}
          </article>
        ))}
      </div>
    </div>
  );
}
