import { useEffect, useState } from "react";

export const PAGE_SIZES = [10, 25, 50];

/**
 * What a person does to a long list: type a search, pick a page, pick a page size. Typing waits a moment,
 * and any change of search or size goes back to the first page. Filters are the caller's own state:
 * call `first()` when one changes.
 */
export default function useListControls(initialSize = PAGE_SIZES[0]) {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [size, setSizeState] = useState(initialSize);
  const [page, setPage] = useState(1);

  useEffect(() => {
    // Only a changed search starts again: doing it for none would undo a page picked as the list appeared.
    if (text.trim() === search) return;
    const timer = setTimeout(() => {
      setSearch(text.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [text]);

  return {
    text, setText, search, page, setPage, size,
    setSize: (n) => { setSizeState(Number(n)); setPage(1); },
    first: () => setPage(1),
    clear: () => { setText(""); setSearch(""); setPage(1); },
  };
}
