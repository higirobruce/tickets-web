"use client";
import { PAGE_SIZES } from "../hooks/useListControls";
import { useT } from "../lib/i18n/client";

/** The search box above a long list. */
export function SearchField({ id, value, onChange, placeholder }) {
  const t = useT();
  return (
    <div className="grow basis-56">
      <label htmlFor={id} className="label">{t("Search")}</label>
      <input id={id} type="search" className="input py-1.5" placeholder={placeholder ?? t("Search")} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** A labelled drop-down for narrowing a list. `options` is [value, label] pairs. */
export function FilterField({ id, label, value, onChange, options, width = "!w-40" }) {
  return (
    <div className="min-w-0 max-w-full">
      <label htmlFor={id} className="label">{label}</label>
      <select id={id} className={`input ${width} py-1.5`} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </div>
  );
}

/** How many rows a page holds. */
export function PerPage({ id, value, onChange }) {
  const t = useT();
  return <FilterField id={id} label={t("Per page")} value={value} onChange={onChange} width="!w-24" options={PAGE_SIZES.map((n) => [n, n])} />;
}
