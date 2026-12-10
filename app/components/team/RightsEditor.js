"use client";
import { MEMBER_PRESETS, PRESETS, levelOf, optionsFor, withLevel, withRight, withoutRight } from "../../lib/rights";
import { msg } from "../../lib/i18n/core";
import { useT } from "../../lib/i18n/client";

const LEVELS = [["none", msg("No access")], ["view", msg("View")], ["manage", msg("Manage")]];
const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

function Area({ area, rights, onChange }) {
  const t = useT();
  const level = levelOf(rights, area.id);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3.5 py-3">
      <div className="min-w-0 flex-1 basis-52">
        <div className="text-sm font-medium">{t(area.name)}</div>
        <div className="text-xs text-muted">{t("View: {what}", { what: t(area.view) })}</div>
        <div className="text-xs text-muted">{t("Manage: {what}", { what: t(area.manage) })}</div>
      </div>
      <div role="radiogroup" aria-label={t(area.name)} className="flex shrink-0 gap-0.5 rounded-full bg-head p-0.5 ring-1 ring-line">
        {LEVELS.map(([id, label]) => (
          <label key={id} className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium text-ink-soft hover:text-brand has-[:checked]:bg-night has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand">
            <input type="radio" name={`right-${area.id}`} className="sr-only" checked={level === id} onChange={() => onChange(withLevel(rights, area.id, id))} />
            {t(label)}
          </label>
        ))}
      </div>
    </div>
  );
}

/** What a platform user, or with `kind` "member" an organiser's own person, may see and do: each area as no access, view or manage, then the single rights. */
export default function RightsEditor({ value, onChange, kind }) {
  const t = useT();
  const { areas, switches } = optionsFor(kind);
  const presets = kind === "member" ? MEMBER_PRESETS : PRESETS;
  const heading = "text-xs font-semibold uppercase tracking-wide text-muted";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted">{t("Start from:")}</span>
        {presets.map((preset) => (
          <button key={preset.id} type="button" aria-pressed={same(value, preset.rights)} className="btn-ghost btn-sm aria-pressed:!bg-brand-soft aria-pressed:!ring-brand" onClick={() => onChange([...preset.rights])}>{t(preset.name)}</button>
        ))}
      </div>
      <p className="text-xs text-muted">{t("A choice brings the ones it cannot work without: attendees, for example, also needs events.")}</p>
      <div className="space-y-2">
        <h4 className={heading}>{t("Areas")}</h4>
        <div className="divide-y divide-hair overflow-hidden rounded-[var(--radius-control)] ring-1 ring-line">
          {areas.map((area) => <Area key={area.id} area={area} rights={value} onChange={onChange} />)}
        </div>
      </div>
      <div className="space-y-2">
        <h4 className={heading}>{t("Also allow")}</h4>
        <div className="divide-y divide-hair overflow-hidden rounded-[var(--radius-control)] ring-1 ring-line">
          {switches.map((right) => (
            <label key={right.id} className="flex cursor-pointer items-start gap-3 px-3.5 py-3 text-sm hover:bg-head has-[:checked]:bg-brand-soft">
              <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-brand" checked={value.includes(right.id)} onChange={(e) => onChange((e.target.checked ? withRight : withoutRight)(value, right.id))} />
              <span className="min-w-0">
                <span className="block font-medium">{t(right.name)}</span>
                <span className="block text-xs text-muted">{t(right.hint)}</span>
              </span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
