"use client";
import Link from "next/link";
import { msg } from "../lib/i18n/core";
import { useT } from "../lib/i18n/client";
import { MapPinIcon } from "@heroicons/react/24/outline";
import PosterImage from "./PosterImage";
import { eventTime } from "../lib/format";
import { eventPath, eventState, priceText, saleState } from "../lib/events";

/** The one badge worth showing on a poster, most important first. */
function badge(event, state, manage, t) {
  if (manage && event.published === false) return { chip: "chip-warn", text: t("Draft") };
  if (state === "past") return { chip: "chip-muted", text: t("Past event") };
  if (state === "cancelled") return { chip: "chip-bad", text: t("Cancelled") };
  if (state === "postponed") return { chip: "chip-warn", text: t("Postponed") };
  if (state === "sold-out") return { chip: "chip-muted", text: t("Sold out") };
  if (eventState(event) === "ongoing") return { chip: "chip-warn", text: t("Ongoing") };
  const packages = event.packages || [];
  const remaining = packages.reduce((sum, p) => (typeof p.remaining === "number" ? sum + p.remaining : sum), 0);
  // Only when every package is capped does the sum say how many seats are left.
  const capped = packages.length > 0 && packages.every((p) => typeof p.remaining === "number");
  return capped && remaining <= 20 ? { chip: "chip-warn", text: t.n(remaining, "{count} left", "{count} left") } : null;
}

const CLOSED = { past: msg("Ended"), cancelled: msg("Cancelled"), postponed: msg("Postponed"), "sold-out": msg("Sold out") };

/**
 * Poster-first event card. The date is set as a stamp so a list reads like a calendar.
 * `manage` is the organiser's view: it flags drafts and offers no purchase button, only the `actions` given.
 */
export default function EventCard({ event, href, manage = false, actions }) {
  const t = useT();
  const date = eventTime(event.date).locale(t.lang);
  const state = saleState(event);
  const packages = event.packages || [];
  const target = href || eventPath(event);
  const label = badge(event, state, manage, t);

  return (
    <article className="card overflow-hidden flex flex-col min-w-0">
      <Link href={target} tabIndex={-1} aria-hidden="true" className="relative block aspect-[16/10] overflow-hidden bg-night">
        <PosterImage src={event.imageUrl} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className={state === "past" ? "grayscale opacity-70" : ""} />
        <div className="absolute left-3 top-3 bg-surface text-ink rounded-[var(--radius-control)] px-2.5 py-1.5 text-center leading-none">
          <div className="font-display font-semibold text-2xl">{date.format("DD")}</div>
          <div className="text-[11px] font-medium tracking-wide">{date.format("MMM").replace(".", "").toUpperCase()}</div>
        </div>
        {label && <span className={`absolute right-3 top-3 ${label.chip}`}>{label.text}</span>}
      </Link>
      <div className="p-5 flex flex-col gap-4 flex-1">
        <div className={`space-y-1 ${manage ? "" : "flex-1"}`}>
          <h3 className="font-display font-medium text-lg leading-snug">
            <Link href={target} className="hover:text-brand">{event.title}</Link>
          </h3>
          <div className="text-sm text-ink-soft">{date.format("ddd D MMM YYYY, HH:mm")}</div>
          <div className="text-sm text-ink-soft flex items-center gap-1.5">
            {!manage && <MapPinIcon className="w-4 h-4 shrink-0" />}
            <span className="truncate">{event.location}</span>
          </div>
        </div>
        {packages.length > 0 ? (
          <ul className="border-t border-mist text-sm">
            {manage && (
              <li aria-hidden="true" className="flex items-baseline gap-2 pt-1.5 text-[11px] uppercase tracking-wide text-ink-soft">
                <span className="flex-1">{t("Package")}</span>
                <span className="w-12 text-right">{t("Places")}</span>
                <span className="w-14 text-right">{t("Scanned")}</span>
                <span className="w-[5.5rem] text-right">{t("Price")}</span>
              </li>
            )}
            {packages.map((p) => (
              <li key={p._id || p.title} className="flex items-baseline justify-between gap-2 border-b border-mist py-1.5">
                <span className={`min-w-0 flex-1 break-words ${p.soldOut ? "text-ink-soft line-through" : ""}`}>{p.title}</span>
                {manage && (
                  <>
                    <span className="w-12 text-right tabular-nums" title={t("Total number of places")} aria-label={t("Places: {count}", { count: typeof p.capacity === "number" ? p.capacity : t("no limit") })}>
                      {typeof p.capacity === "number" ? t.num(p.capacity) : "∞"}
                    </span>
                    <span className="w-14 text-right tabular-nums" title={t("Tickets scanned at the gate")} aria-label={t("Scanned: {count}", { count: p.scanned ?? 0 })}>
                      {t.num(p.scanned)}
                    </span>
                  </>
                )}
                <span className={`shrink-0 whitespace-nowrap ${manage ? "w-[5.5rem] text-right" : ""}`}>
                  {p.soldOut && !manage && <span className="mr-2 text-xs text-ink-soft">{t("Sold out")}</span>}
                  <span className={`font-semibold tabular-nums ${p.soldOut ? "text-ink-soft line-through" : ""}`}>{priceText(p, t)}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">{t("No tickets on sale")}</p>
        )}
        {!manage && (CLOSED[state] ? (
          <span className="btn-off self-end">{t(CLOSED[state])}</span>
        ) : state === "no-tickets" ? (
          <Link href={target} className="btn-ghost btn-sm self-end">{t("Details")}</Link>
        ) : (
          <Link href={target} className="btn-primary w-full">{t("Buy ticket")}</Link>
        ))}
        {actions && <div className="mt-auto flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </article>
  );
}
