"use client";
import { useState } from "react";
import { suggestEmail, validEmail } from "../lib/email";
import { useT } from "../lib/i18n/client";

/**
 * The buyer's email, with a nudge for a likely slip in the provider's name ("gmial.com"). It never blocks by
 * itself: the form says whether the address is required. `autoComplete` is "off" when typing someone else's.
 */
export default function EmailField({ id, value, onChange, disabled, label, autoComplete = "email", required }) {
  const t = useT();
  const [checked, setChecked] = useState(false);
  const suggestion = checked && value.trim() ? suggestEmail(value) : null;
  const wrong = checked && value.trim() && !validEmail(value);
  return (
    <div>
      <label htmlFor={id} className="label">{label ?? t("Email for tickets (optional)")}</label>
      <input
        id={id}
        type="email"
        className="input"
        value={value}
        onChange={(e) => { onChange(e.target.value); setChecked(false); }}
        onBlur={() => setChecked(true)}
        disabled={disabled}
        autoComplete={autoComplete}
        aria-required={required || undefined}
        aria-invalid={wrong ? true : undefined}
        aria-describedby={suggestion || wrong ? `${id}-hint` : undefined}
      />
      {(suggestion || wrong) && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-ink-soft">
          {suggestion
            ? t("Did you mean {email}?", { email: <button type="button" className="link" onClick={() => { onChange(suggestion); setChecked(false); }}>{suggestion}</button> })
            : t("That email address does not look right.")}
        </p>
      )}
    </div>
  );
}
