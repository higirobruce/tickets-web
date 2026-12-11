"use client";
import Link from "next/link";
import { useState } from "react";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { isOver } from "@/app/lib/events";
import { msg } from "@/app/lib/i18n/core";
import { useT } from "@/app/lib/i18n/client";

/** What each kind of team account is for. */
export const ROLES = {
  staff: { name: msg("Gate staff"), add: msg("Add gate staff"), does: msg("Admits tickets at the door"), without: msg("Without an event they cannot admit tickets."), later: msg("You can add them now and choose events later; until then they cannot admit tickets."), none: msg("No events yet: cannot admit tickets") },
  agent: { name: msg("Agent"), add: msg("Add agent"), does: msg("Confirms merchant code payments"), without: msg("Without an event they cannot confirm payments."), later: msg("You can add them now and choose events later; until then they cannot confirm payments."), none: msg("No events yet: cannot confirm payments") },
};

export const merchantLabel = (m) => `${m.code} · ${m.name}`;

/** Whose records an agent's point of sale and merchant codes are, when they are one organiser's: `owner`, or `mixed` when they are not. */
export function deskOwner(desk, value) {
  const records = [desk.places.find((p) => p._id === value.pointOfSale), ...desk.merchants.filter((m) => value.merchants.includes(m._id))].filter(Boolean);
  const owners = [...new Set(records.map((r) => r.organiser).filter(Boolean))];
  return { owner: owners.length === 1 ? owners[0] : null, mixed: owners.length > 1 };
}

/** The events a person can be given: the ones still to come, plus any they already have. */
const choices = (events, had) => events.filter((e) => !isOver(e) || had.includes(e._id));

/** What "all events" means for this person: the organiser's own, or every event on the platform. */
export const allLabel = (t, scope) => (scope === "own" ? t("All my events, including new ones") : scope ? t("All of {name}'s events, including new ones", { name: scope }) : t("All events, including new ones"));

const SEARCH_FROM = 8; // a shorter list is read at a glance

/** Any number of things from a list: one per row, with a search once it is long and a count of the chosen. */
export function Picker({ legend, options, chosen, onChange, search, empty }) {
  const t = useT();
  const [text, setText] = useState("");
  // What was chosen when the list opened comes first; rows then stay where they are while being ticked.
  const [first] = useState(() => new Set(chosen));
  const needle = text.trim().toLowerCase();
  const rows = [...options]
    .sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)))
    .filter((o) => !needle || `${o.title} ${o.note || ""}`.toLowerCase().includes(needle));
  const toggle = (id) => onChange(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="sr-only">{legend}</legend>
      <div className="flex items-baseline justify-between gap-3">
        <span aria-hidden="true" className="label !mb-0">{legend}</span>
        <span className="text-xs text-muted">
          <span aria-live="polite">{t.n(chosen.length, "{count} selected", "{count} selected")}</span>
          {chosen.length > 0 && <button type="button" className="link ml-3 cursor-pointer" onClick={() => onChange([])}>{t("Clear")}</button>}
        </span>
      </div>
      {options.length >= SEARCH_FROM && (
        <div className="relative">
          <MagnifyingGlassIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input type="search" className="input !pl-9" aria-label={search} placeholder={search} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
        </div>
      )}
      {options.length === 0 ? (
        <p className="text-sm text-ink-soft">{empty}</p>
      ) : rows.length === 0 ? (
        <p className="py-2 text-sm text-ink-soft">{t("Nothing matches “{search}”.", { search: text.trim() })}</p>
      ) : (
        <div className="divide-y divide-hair overflow-hidden rounded-[var(--radius-control)] ring-1 ring-line">
          {rows.map((o) => (
            <label key={o.id} className="flex cursor-pointer items-start gap-3 px-3.5 py-3 text-sm hover:bg-head has-[:checked]:bg-brand-soft">
              <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-brand" checked={chosen.includes(o.id)} onChange={() => toggle(o.id)} />
              <span className="min-w-0">
                <span className="block font-medium break-words">{o.title}</span>
                {o.note && <span className="block text-xs text-muted break-words">{o.note}</span>}
              </span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

/** One choice of a few, each explained: a card with its radio button. */
export function Choice({ name, checked, onChange, title, text }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-control)] p-3.5 text-sm ring-1 ring-line hover:bg-head has-[:checked]:bg-brand-soft has-[:checked]:ring-2 has-[:checked]:ring-brand">
      <input type="radio" name={name} className="mt-0.5 size-4 shrink-0 accent-brand" checked={checked} onChange={onChange} />
      <span className="min-w-0">
        <span className="block font-medium break-words">{title}</span>
        {text && <span className="block text-xs text-muted">{text}</span>}
      </span>
    </label>
  );
}

/** Which events a person works on: all of them, or the ones ticked. `had` keeps their ended events listed. */
export function EventAccess({ events, had = [], value, onChange, scope }) {
  const t = useT();
  const options = choices(events, had).map((e) => ({ id: e._id, title: e.title, note: `${t.date(e.date, "ddd D MMM YYYY")}${isOver(e) ? ` · ${t("ended")}` : ""}` }));
  const set = (change) => onChange({ ...value, ...change });
  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label={t("Events they work on")} className="grid gap-2">
        <Choice name="event-access" checked={value.allEvents} onChange={() => set({ allEvents: true })} title={allLabel(t, scope)} />
        <Choice name="event-access" checked={!value.allEvents} onChange={() => set({ allEvents: false })} title={t("Only the events chosen here")} />
      </div>
      {!value.allEvents && (
        <Picker legend={t("Events")} options={options} chosen={value.events} onChange={(chosen) => set({ events: chosen })} search={t("Search events")} empty={t("There are no upcoming events to assign.")} />
      )}
    </div>
  );
}

/** Where an agent works, and which merchant codes they confirm. One point of sale; any number of codes. */
export function DeskAccess({ desk, value, onChange }) {
  const t = useT();
  const { merchants, places } = desk;
  const set = (change) => onChange({ ...value, ...change });
  if (!merchants.length || !places.length) {
    return (
      <p className="notice-warn">
        {t(
          !merchants.length && !places.length
            ? msg("An agent needs a point of sale and a merchant code. Add them on the {page} page first.")
            : !places.length
              ? msg("An agent needs a point of sale and a merchant code. Add a point of sale on the {page} page first.")
              : msg("An agent needs a point of sale and a merchant code. Add a merchant on the {page} page first."),
          { page: <Link href={desk.href || "/admin/merchants"} className="link">{desk.href === "/organiser/selling" ? t("Selling") : t("Merchants")}</Link> }
        )}
      </p>
    );
  }
  const place = places.find((p) => p._id === value.pointOfSale);
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="desk-place" className="label">{t("Point of sale")}</label>
        <select id="desk-place" className="input" value={value.pointOfSale} onChange={(e) => set({ pointOfSale: e.target.value })}>
          <option value="">{t("Choose a point of sale")}</option>
          {places.map((p) => <option key={p._id} value={p._id}>{p.organiserName ? `${p.name} · ${p.organiserName}` : p.name}</option>)}
        </select>
        {place && <p className="mt-1.5 text-xs text-muted break-words">{place.address}</p>}
      </div>
      <Picker
        legend={t("Merchant codes they handle")}
        options={merchants.map((m) => ({ id: m._id, title: m.code, note: m.organiserName ? `${m.name} · ${m.organiserName}` : m.name }))}
        chosen={value.merchants}
        onChange={(chosen) => set({ merchants: chosen })}
        search={t("Search codes or names")}
      />
    </div>
  );
}
