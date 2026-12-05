"use client";
import { useState } from "react";
import { MagnifyingGlassIcon, MapPinIcon, PhoneIcon } from "@heroicons/react/24/outline";
import { msg } from "../lib/i18n/core";
import { useT } from "../lib/i18n/client";

const SEARCH_FROM = 6; // a shorter list is read at a glance

/** A number as people here say it: +257 79 00 01 00. Other countries are grouped in threes. */
function spoken(phone) {
  const burundi = phone.match(/^\+257(\d{8})$/);
  if (burundi) return `+257 ${burundi[1].match(/\d{2}/g).join(" ")}`;
  const other = phone.match(/^\+(\d{3})(\d+)$/);
  return other ? `+${other[1]} ${other[2].match(/\d{1,3}/g).join(" ")}` : phone;
}

const STEPS = [
  msg("Call or visit one of the points of sale below."),
  msg("Say which ticket you want and how many, give your phone number and email, and pay as the agent tells you."),
  msg("Your ticket arrives by SMS and email once the agent has recorded the payment."),
];

/** One point of sale. The numbers and merchants of its agents show only where there are agents. */
function Point({ point }) {
  const t = useT();
  const { name, address, contacts } = point;
  return (
    <li className="rounded-[var(--radius-control)] ring-1 ring-line">
      <div className="flex gap-2 p-4">
        <MapPinIcon className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden="true" />
        <div className="min-w-0 break-words">
          <h3 className="font-semibold">{name}</h3>
          {address && <p className="text-sm text-ink-soft">{address}</p>}
        </div>
      </div>
      {contacts.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {contacts.map(({ phone, merchants }) => (
            <li key={phone ?? "none"} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-ink-soft">
                <span>{merchants.length > 1 ? t("Merchants:") : t("Merchant:")}</span>
                {merchants.map((merchant) => <span key={merchant} className="chip-muted !whitespace-normal">{merchant}</span>)}
              </p>
              {phone && (
                // The number itself is the label: it can be copied or typed into another phone.
                <a href={`tel:${phone}`} className="btn-secondary shrink-0 tabular-nums max-sm:w-full" aria-label={t("Call {place} on {phone}", { place: name, phone: spoken(phone) })}>
                  <PhoneIcon className="size-4" aria-hidden="true" />
                  {spoken(phone)}
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** Shown while buyers cannot pay on the website: the places they can buy this event's tickets. */
export default function WhereToBuy({ points }) {
  const t = useT();
  const [text, setText] = useState("");
  const needle = text.trim().toLowerCase();
  const rows = needle
    ? points.filter((p) => [p.name, p.address, ...p.contacts.flatMap((c) => c.merchants)].join(" ").toLowerCase().includes(needle))
    : points;
  return (
    <section id="where-to-buy" aria-labelledby="where-title" className="card scroll-mt-24 space-y-4 p-5 sm:p-6">
      <div className="space-y-1">
        <h2 id="where-title" className="section-title">{t("Where to buy tickets")}</h2>
        <p className="text-sm text-ink-soft">{t("Online payment is not available yet. Buy your ticket from one of our agents.")}</p>
      </div>
      {points.length === 0 ? (
        <div className="notice-warn">
          {t("No point of sale is listed yet. Call TikEventz on {phone} to ask where to buy.", { phone: <a href="tel:+25762008888" className="link whitespace-nowrap">+257 62 008 888</a> })}
        </div>
      ) : (
        <>
          <ol className="space-y-2 text-sm">
            {STEPS.map((step, i) => (
              <li key={step} className="flex gap-3">
                <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand">{i + 1}</span>
                <span className="min-w-0 pt-0.5">{t(step)}</span>
              </li>
            ))}
          </ol>
          {points.length >= SEARCH_FROM && (
            <div className="space-y-1.5">
              <label htmlFor="point-search" className="label">{t("Find a point of sale near you")}</label>
              <div className="relative">
                <MagnifyingGlassIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <input id="point-search" type="search" className="input !pl-9" placeholder={t("Area, street or name")} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
              </div>
              <p role="status" className="text-xs text-muted">{needle ? t.n(points.length, "{found} of {count} point of sale", "{found} of {count} points of sale", { found: rows.length }) : t.n(points.length, "{count} point of sale", "{count} points of sale")}</p>
            </div>
          )}
          {rows.length === 0 ? (
            <p className="text-sm text-ink-soft">{t("No point of sale matches “{search}”. Try another area or name.", { search: text.trim() })}</p>
          ) : (
            <ul className="space-y-3">
              {rows.map((point, i) => <Point key={`${point.name}-${i}`} point={point} />)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
