"use client";
import { countryExample, countryIso, countryName } from "../lib/phone";
import { useT } from "../lib/i18n/client";

/**
 * A phone number input with its country in front: a plain +257 when the server can text only one country, a
 * choice (+257 BI, +250 RW) when it can text more. Pass what usePhoneInput gives.
 */
export default function PhoneField({ id, phone, placeholder, disabled = false, ariaLabel, className = "" }) {
  const t = useT();
  const { countries, code, value, setCode, type } = phone;
  const many = countries.length > 1;
  return (
    <div className="relative">
      {many ? (
        <select aria-label={t("Country")} className="absolute inset-y-0 left-0 w-[5.75rem] rounded-l-[var(--radius-control)] border-0 bg-transparent pl-3 pr-1 text-sm text-ink-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-brand" value={code} onChange={(e) => setCode(e.target.value)} disabled={disabled}>
          {countries.map((c) => <option key={c} value={c} title={countryName(c)}>{`+${c} ${countryIso(c)}`.trim()}</option>)}
        </select>
      ) : (
        <span className="absolute inset-y-0 left-3 flex items-center text-sm text-ink-soft">+{code}</span>
      )}
      <input
        id={id}
        aria-label={ariaLabel}
        type="tel"
        inputMode="numeric"
        className={`input ${many ? "pl-[6.25rem]" : "pl-14"} ${className}`}
        placeholder={placeholder ?? t(countryExample(code))}
        value={value}
        onChange={(e) => type(e.target.value)}
        disabled={disabled}
        autoComplete="off"
      />
    </div>
  );
}
