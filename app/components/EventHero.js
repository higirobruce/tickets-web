import PosterImage from "./PosterImage";
import { eventTime } from "../lib/format";
import { CalendarDaysIcon, MapPinIcon, MusicalNoteIcon } from "@heroicons/react/24/outline";

/** Full-width poster with the event's name and the three facts every buyer needs. */
export default function EventHero({ event }) {
  const date = eventTime(event.date);
  return (
    <section className="relative flex flex-col justify-end overflow-hidden rounded-[var(--radius-card)] bg-night text-white min-h-72 sm:min-h-96 lg:min-h-[30rem]">
      <PosterImage src={event.imageUrl} priority sizes="100vw" />
      <div className="absolute inset-0 bg-gradient-to-t from-night via-night/60 to-transparent" />
      {/* In the flow, so a long title makes the poster taller instead of spilling out of it. */}
      <div className="relative p-5 pt-16 sm:p-8 sm:pt-24 space-y-3">
        <div className="flex items-center gap-2 text-sm">
          <span className="chip bg-surface text-ink">{date.format("ddd D MMM YYYY")}</span>
          {event.status && event.status !== "upcoming" && event.status !== "pending" && (
            <span className={`${event.status === "cancelled" ? "chip-bad" : "chip-warn"} capitalize`}>{event.status}</span>
          )}
        </div>
        <h1 className="font-display font-medium text-3xl sm:text-5xl leading-[1.12] max-w-3xl">{event.title}</h1>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/85">
          <span className="inline-flex items-center gap-1.5"><CalendarDaysIcon className="w-4 h-4" />{date.format("HH:mm")}</span>
          <span className="inline-flex items-center gap-1.5"><MapPinIcon className="w-4 h-4" />{event.location}</span>
          {event.artist && <span className="inline-flex items-center gap-1.5"><MusicalNoteIcon className="w-4 h-4" />{event.artist}</span>}
        </div>
      </div>
    </section>
  );
}
