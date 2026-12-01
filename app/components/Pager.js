"use client";

/** "Showing 11–20 of 57" with Previous and Next. The buttons appear only when there is more than a page. */
export default function Pager({ page, pages, total, from, to, onPage, className = "" }) {
  if (!total) return null;
  return (
    <nav aria-label="Pages" className={`flex flex-wrap items-center justify-between gap-3 ${className}`}>
      <div className="text-sm text-ink-soft tabular-nums">
        Showing {from.toLocaleString()}–{to.toLocaleString()} of {total.toLocaleString()}
      </div>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <button type="button" className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
          <span className="text-sm tabular-nums px-1">Page {page} of {pages}</span>
          <button type="button" className="btn-ghost btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
        </div>
      )}
    </nav>
  );
}

/** Where a server-paged list stands, in the terms Pager takes; `shown` is how many rows are on this page. */
export const placeOf = (data, shown) => {
  const from = data && data.total ? (data.page - 1) * data.size + 1 : 0;
  return { page: data?.page ?? 1, pages: data?.pages ?? 1, total: data?.total ?? 0, from, to: from + shown - 1 };
};
