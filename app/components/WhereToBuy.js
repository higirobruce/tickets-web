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
  msg("Call or visit one of the agents below."),
  msg("Say which ticket you want and how many, give your phone number and email, and pay as the agent tells you."),
  msg("Your ticket arrives by SMS and email once the agent has recorded the payment."),
];

function Agent({ seller }) {
  const t = useT();
  const { name, phone, pointOfSale, merchants } = seller;
  return (
    <li className="flex flex-col gap-3 rounded-[var(--radius-control)] p-4 ring-1 ring-line sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <h3 className="font-semibold break-words">{name}</h3>
        {pointOfSale && (
          <p className="flex gap-1.5 text-sm text-ink-soft">
            <MapPinIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">
              <span className="font-medium text-ink">{pointOfSale.name}</span>
              {pointOfSale.address && <span className="block">{pointOfSale.address}</span>}
            </span>
          </p>
        )}
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
          <span>{merchants.length > 1 ? t("Merchants:") : t("Merchant:")}</span>
          {merchants.map((merchant, i) => <span key={`${merchant}-${i}`} className="chip-muted !whitespace-normal">{merchant}</span>)}
        </p>
      </div>
      {phone && (
        // The number itself is the label: it can be copied or typed into another phone.
        <a href={`tel:${phone}`} className="btn-secondary shrink-0 tabular-nums max-sm:w-full" aria-label={t("Call {name} on {phone}", { name, phone: spoken(phone) })}>
          <PhoneIcon className="size-4" aria-hidden="true" />
          {spoken(phone)}
        </a>
      )}
    </li>
  );
}

/** Shown while buyers cannot pay on the website: who they can buy this event's tickets from. */
export default function WhereToBuy({ sellers }) {
  const t = useT();
  const [text, setText] = useState("");
  const needle = text.trim().toLowerCase();
  const rows = needle
    ? sellers.filter((s) => [s.name, s.pointOfSale?.name, s.pointOfSale?.address, ...s.merchants].join(" ").toLowerCase().includes(needle))
    : sellers;

  return (
    <section id="where-to-buy" aria-labelledby="where-title" className="card scroll-mt-24 space-y-4 p-5 sm:p-6">
      <div className="space-y-1">
        <h2 id="where-title" className="section-title">{t("Where to buy tickets")}</h2>
        <p className="text-sm text-ink-soft">{t("Online payment is not available yet. Buy your ticket from one of our agents.")}</p>
      </div>
      {sellers.length === 0 ? (
        <div className="notice-warn">
          {t("No agent is listed for this event yet. Call TikEventz on {phone} to ask where to buy.", { phone: <a href="tel:+25765192808" className="link whitespace-nowrap">+257 65 19 28 08</a> })}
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
          {sellers.length >= SEARCH_FROM && (
            <div className="space-y-1.5">
              <label htmlFor="agent-search" className="label">{t("Find an agent near you")}</label>
              <div className="relative">
                <MagnifyingGlassIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <input id="agent-search" type="search" className="input !pl-9" placeholder={t("Area, street or name")} autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
              </div>
              <p role="status" className="text-xs text-muted">{needle ? t.n(sellers.length, "{found} of {count} agent", "{found} of {count} agents", { found: rows.length }) : t.n(sellers.length, "{count} agent", "{count} agents")}</p>
            </div>
          )}
          {rows.length === 0 ? (
            <p className="text-sm text-ink-soft">{t("No agent matches “{search}”. Try another area or name.", { search: text.trim() })}</p>
          ) : (
            <ul className="space-y-3">
              {rows.map((seller, i) => <Agent key={`${seller.name}-${seller.phone}-${i}`} seller={seller} />)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
