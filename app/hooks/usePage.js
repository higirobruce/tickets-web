import { useEffect, useState } from "react";

/** One page of a list that is already all here: the rows to show, and where they sit in the whole. */
export default function usePage(items, size = 10, resetKey = "") {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [resetKey]);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, pages);
  const rows = items.slice((current - 1) * size, current * size);
  const from = items.length ? (current - 1) * size + 1 : 0;
  return { rows, page: current, pages, total: items.length, from, to: from + rows.length - 1, setPage };
}
