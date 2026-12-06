"use client";
import { useState } from "react";
import { MinusIcon, PlusIcon } from "@heroicons/react/24/outline";
import { useT } from "../lib/i18n/client";

/**
 * A ticket that admits several people: how many are in already, and a number to let in now. It starts at
 * one, so a tap cannot let in more people than came; "All" is one tap for a group that arrives together.
 */
export default function AdmitPeople({ entry, busy, onAdmit, onCancel }) {
  const t = useT();
  const [people, setPeople] = useState(1);
  const left = entry.remaining;
  const step = (by) => setPeople((n) => Math.min(left, Math.max(1, n + by)));
  return (
    <div className="space-y-4">
      <div className="space-y-0.5">
        <p className="font-display text-xl font-semibold">{t("{entered} of {admits} are in", { entered: t.num(entry.entered), admits: t.num(entry.admits) })}</p>
        <p className="text-sm text-ink-soft">{t.n(left, "{count} can still enter on this ticket.", "{count} can still enter on this ticket.")}</p>
      </div>
      <div className="space-y-2">
        <p id="admit-now" className="label">{t("How many are coming in now?")}</p>
        <div className="flex items-center gap-3" role="group" aria-labelledby="admit-now">
          <button type="button" className="btn-secondary size-12 !p-0" aria-label={t("One fewer")} disabled={busy || people <= 1} onClick={() => step(-1)}>
            <MinusIcon className="size-5" aria-hidden="true" />
          </button>
          <output aria-live="polite" className="min-w-12 text-center font-display text-3xl font-semibold tabular-nums">{t.num(people)}</output>
          <button type="button" className="btn-secondary size-12 !p-0" aria-label={t("One more")} disabled={busy || people >= left} onClick={() => step(1)}>
            <PlusIcon className="size-5" aria-hidden="true" />
          </button>
          {left > 1 && (
            <button type="button" className="btn-ghost btn-sm ml-auto" disabled={busy || people === left} onClick={() => setPeople(left)}>
              {t("All {count}", { count: t.num(left) })}
            </button>
          )}
        </div>
      </div>
      <div className="flex gap-3">
        <button type="button" className="btn-primary flex-1" disabled={busy} onClick={() => onAdmit(people)}>
          {busy ? t("Admitting...") : t.n(people, "Admit {count} person", "Admit {count} people")}
        </button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={onCancel}>{t("Cancel")}</button>
      </div>
    </div>
  );
}
