"use client";
import { forwardRef, useState } from "react";
import { useT } from "../lib/i18n/client";

/**
 * A file picker worded by the site: the browser words its own button in the browser's language. The input
 * stays in the page, so the label, the keyboard and the ref work as they would on a plain one.
 */
const FileField = forwardRef(function FileField({ id, accept, onChange }, ref) {
  const t = useT();
  const [name, setName] = useState("");
  return (
    <div className="flex min-w-0 items-center gap-3 text-sm">
      <input
        id={id}
        ref={ref}
        type="file"
        accept={accept}
        className="peer sr-only"
        onChange={(e) => {
          setName(e.target.files?.[0]?.name || "");
          onChange?.(e);
        }}
      />
      <label htmlFor={id} aria-hidden="true" className="shrink-0 cursor-pointer rounded-full bg-brand-soft px-4 py-2 font-medium text-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand">
        {t("Choose a file")}
      </label>
      <span className="min-w-0 truncate text-ink-soft">{name || t("No file chosen")}</span>
    </div>
  );
});

export default FileField;
