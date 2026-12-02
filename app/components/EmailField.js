"use client";
import { useState } from "react";
import { suggestEmail, validEmail } from "../lib/email";

/** The buyer's email, with a nudge for a likely slip in the provider's name ("gmial.com"). Never blocks. */
export default function EmailField({ id, value, onChange, disabled }) {
  const [checked, setChecked] = useState(false);
  const suggestion = checked && value.trim() ? suggestEmail(value) : null;
  const wrong = checked && value.trim() && !validEmail(value);
  return (
    <div>
      <label htmlFor={id} className="label">Email for tickets (optional)</label>
      <input
        id={id}
        type="email"
        className="input"
        value={value}
        onChange={(e) => { onChange(e.target.value); setChecked(false); }}
        onBlur={() => setChecked(true)}
        disabled={disabled}
        autoComplete="email"
        aria-invalid={wrong ? true : undefined}
        aria-describedby={suggestion || wrong ? `${id}-hint` : undefined}
      />
      {(suggestion || wrong) && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-ink-soft">
          {suggestion ? (
            <>
              Did you mean{" "}
              <button type="button" className="link" onClick={() => { onChange(suggestion); setChecked(false); }}>{suggestion}</button>?
            </>
          ) : "That email address does not look right."}
        </p>
      )}
    </div>
  );
}
