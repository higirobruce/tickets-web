"use client";
import Link from "next/link";
import { useT } from "../lib/i18n/client";

/** Where this screen sits: links back up, then its own name. `items` is [label, href?] pairs. */
export default function Breadcrumb({ items }) {
  const t = useT();
  return (
    <nav aria-label={t("Breadcrumb")} className="flex flex-wrap gap-2 text-sm text-muted">
      {items.map(([label, href], i) => (
        <span key={label + i} className="flex gap-2 min-w-0">
          {i > 0 && <span aria-hidden="true">/</span>}
          {href ? <Link href={href} className="link">{label}</Link> : <span className="break-words">{label}</span>}
        </span>
      ))}
    </nav>
  );
}
