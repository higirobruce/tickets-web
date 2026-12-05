import PosterImage, { PosterBackdrop } from "./PosterImage";
import { eventTime } from "../lib/format";
import { EVENT_STATES, eventState } from "../lib/events";
import { CalendarDaysIcon, MapPinIcon, MusicalNoteIcon } from "@heroicons/react/24/outline";
import { getT } from "../lib/i18n/server";

/**
 * The event's banner: its name and the three facts every buyer needs, beside the whole poster
 * (above them on a phone), so that the words never cover it. Only the start is shown: when it ends is
 * kept in the background. The poster drifts gently to catch the eye.
 */
export default async function EventHero({ event }) {
  const t = await getT();
  const date = eventTime(event.date).locale(t.lang);
  const state = EVENT_STATES[eventState(event)];
  return (
    <section className="relative isolate overflow-hidden rounded-[var(--radius-card)] bg-night text-white lg:grid lg:grid-cols-2 lg:min-h-[30rem]">
      {event.imageUrl && <PosterBackdrop src={event.imageUrl} sizes="320px" className="-z-10 opacity-60" />}
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/60 to-night/20 lg:bg-gradient-to-r" />
      <div className="float-slow relative m-4 h-80 overflow-hidden rounded-[var(--radius-control)] sm:h-96 lg:order-2 lg:m-6 lg:h-auto">
        <PosterImage src={event.imageUrl} alt={t("Poster for {title}", { title: event.title })} priority backdrop={false} sizes="(min-width: 1024px) 50vw, 100vw" />
      </div>
      <div className="p-5 pt-1 sm:p-8 sm:pt-2 space-y-3 lg:self-center lg:pb-16 lg:pt-8">
        <div className="flex items-center gap-2 text-sm">
          <span className="chip bg-surface text-ink">{date.format("ddd D MMM YYYY")}</span>
          <span className={state.chip}>{t(state.label)}</span>
        </div>
        <h1 className="font-display font-medium text-3xl sm:text-5xl leading-[1.12]">{event.title}</h1>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/85">
          <span className="inline-flex items-center gap-1.5"><CalendarDaysIcon className="w-4 h-4" />{t("Starts {time}", { time: date.format("HH:mm") })}</span>
          <span className="inline-flex items-center gap-1.5"><MapPinIcon className="w-4 h-4" />{event.location}</span>
          {event.artist && <span className="inline-flex items-center gap-1.5"><MusicalNoteIcon className="w-4 h-4" />{event.artist}</span>}
        </div>
      </div>
    </section>
  );
}
