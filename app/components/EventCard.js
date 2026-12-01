import Link from "next/link";
import { MapPinIcon } from "@heroicons/react/24/outline";
import PosterImage from "./PosterImage";
import { eventTime } from "../lib/format";
import { fromPrice, saleState } from "../lib/events";

/** The one badge worth showing on a poster, most important first. */
function badge(event, state, manage) {
  if (manage && event.published === false) return { chip: "chip-warn", text: "Draft" };
  if (state === "past") return { chip: "chip-muted", text: "Past event" };
  if (state === "cancelled") return { chip: "chip-bad", text: "Cancelled" };
  if (event.status === "postponed") return { chip: "chip-warn", text: "Postponed" };
  if (state === "sold-out") return { chip: "chip-muted", text: "Sold out" };
  const packages = event.packages || [];
  const remaining = packages.reduce((sum, p) => (typeof p.remaining === "number" ? sum + p.remaining : sum), 0);
  // Only when every package is capped does the sum say how many seats are left.
  const capped = packages.length > 0 && packages.every((p) => typeof p.remaining === "number");
  return capped && remaining <= 20 ? { chip: "chip-warn", text: `${remaining} left` } : null;
}

const CLOSED = { past: "Ended", cancelled: "Cancelled", "sold-out": "Sold out" };

/**
 * Poster-first event card. The date is set as a stamp so a list reads like a calendar.
 * `manage` is the organiser's view: it flags drafts and offers no purchase button.
 */
export default function EventCard({ event, href, manage = false }) {
  const date = eventTime(event.date);
  const state = saleState(event);
  const price = fromPrice(event);
  const target = href || `/events/${event._id}`;
  const label = badge(event, state, manage);

  return (
    <article className="card overflow-hidden flex flex-col min-w-0">
      <Link href={target} tabIndex={-1} aria-hidden="true" className="relative block aspect-[16/10] overflow-hidden bg-night">
        <PosterImage src={event.imageUrl} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className={state === "past" ? "grayscale opacity-70" : ""} />
        <div className="absolute left-3 top-3 bg-surface text-ink rounded-[var(--radius-control)] px-2.5 py-1.5 text-center leading-none">
          <div className="font-display font-semibold text-2xl">{date.format("DD")}</div>
          <div className="text-[11px] font-medium tracking-wide">{date.format("MMM").toUpperCase()}</div>
        </div>
        {label && <span className={`absolute right-3 top-3 ${label.chip}`}>{label.text}</span>}
      </Link>
      <div className="p-5 flex flex-col gap-4 flex-1">
        <div className="flex-1 space-y-1">
          <h3 className="font-display font-medium text-lg leading-snug">
            <Link href={target} className="hover:text-brand">{event.title}</Link>
          </h3>
          <div className="text-sm text-ink-soft">{date.format("ddd D MMM YYYY, HH:mm")}</div>
          <div className="text-sm text-ink-soft flex items-center gap-1.5">
            <MapPinIcon className="w-4 h-4 shrink-0" />
            <span className="truncate">{event.location}</span>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm">
            {price ? (
              <>
                <span className="text-ink-soft">from </span>
                <span className="font-semibold">{price}</span>
              </>
            ) : (
              <span className="text-ink-soft">No online tickets</span>
            )}
          </div>
          {!manage && (CLOSED[state] ? (
            <span className="btn-off">{CLOSED[state]}</span>
          ) : state === "no-tickets" ? (
            <Link href={target} className="btn-ghost btn-sm">Details</Link>
          ) : (
            <Link href={target} className="btn-primary btn-sm">Buy ticket</Link>
          ))}
        </div>
      </div>
    </article>
  );
}
