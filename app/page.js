import Link from "next/link";
import EventCard from "./components/EventCard";
import EventSlider from "./components/EventSlider";
import PosterImage from "./components/PosterImage";
import Reveal from "./components/Reveal";
import ScrollToHash from "./components/ScrollToHash";
import { fetchPublic } from "./lib/server-api";
import { getT } from "./lib/i18n/server";
import { endOf, eventPath, eventState, isOver, saleState } from "./lib/events";

export const dynamic = "force-dynamic";

const stale = (event) => endOf(event) <= new Date();

export default async function Home() {
  const t = await getT();
  const [list, selling] = await Promise.all([fetchPublic("/events"), fetchPublic("/selling")]);
  const events = list || [];
  const online = selling?.online !== false;
  const upcoming = events
    .filter((e) => !isOver(e))
    // A postponed event whose old date has passed waits at the end for its new one.
    .sort((a, b) => stale(a) - stale(b) || new Date(a.date) - new Date(b.date));
  const past = events
    .filter(isOver)
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 6);
  const onSale = upcoming.filter((e) => saleState(e) === "on-sale");
  const next = onSale[0] || upcoming[0];

  return (
    <main>
      <section className="hero">
        <div className={`page py-12 sm:py-16 grid gap-10 items-center ${next ? "lg:grid-cols-[1.15fr_1fr]" : ""}`}>
          <div className="space-y-6">
            <span className="inline-flex items-center gap-2.5 rounded-full bg-surface py-1.5 pl-1.5 pr-4 text-sm ring-1 ring-mist">
              <span className="size-6 rounded-full bg-brand" aria-hidden="true" />
              {t("Tickets by SMS, entry by QR code")}
            </span>
            <h1 className="space-y-3">
              <span className="block text-4xl sm:text-5xl leading-[1.12]">{t("From launch to the door.")}</span>{" "}
              <span className="block text-2xl sm:text-3xl leading-snug text-brand">{t("Sell tickets, collect payments, and check guests in, all in one place.")}</span>
            </h1>
            <p className="text-ink-soft max-w-prose">
              {online ? t("Pick an event, choose a package and pay from your phone.") : t("Pick an event and buy your ticket from one of our agents.")} {t("Your ticket arrives by SMS and is checked at the gate in a second.")}
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="#events" className="btn-primary btn-lg">{t("Browse events")}</a>
              <Link href="/signup" className="btn-ghost btn-lg">{t("Sell tickets")}</Link>
            </div>
          </div>
          {next && (
            <Reveal delay={150} className={saleState(next) === "on-sale" ? "hop" : ""}>
              <Link href={eventPath(next)} className="group block overflow-hidden rounded-[var(--radius-card)] bg-night text-white">
                <div className="relative aspect-[4/3] overflow-hidden">
                  <PosterImage src={next.imageUrl} priority sizes="(min-width: 1024px) 45vw, 100vw" />
                </div>
                <div className="p-5 space-y-1">
                  <span className="chip bg-gold text-night">{eventState(next) === "ongoing" ? t("Happening now") : t("Next up · {date}", { date: t.date(next.date, "ddd D MMM") })}</span>
                  <div className="font-display font-medium text-2xl line-clamp-2 group-hover:underline underline-offset-4">{next.title}</div>
                  <div className="text-sm text-white/85 truncate">{next.location}</div>
                </div>
              </Link>
            </Reveal>
          )}
        </div>
      </section>

      <div className="page py-12 space-y-14">
        <section id="events" className="scroll-mt-24 space-y-6">
          <ScrollToHash id="events" />
          <h2 className="section-title">{t("Upcoming events")}</h2>
          {upcoming.length === 0 && (
            <div className="card p-10 text-center text-ink-soft">
              {t("Nothing on sale right now. Organising something?")}{" "}
              <Link href="/signup" className="link">{t("Sell your tickets here.")}</Link>
            </div>
          )}
          {upcoming.length > 0 && (
            <Reveal>
              <EventSlider label={t("Upcoming events")}>
                {upcoming.map((event, i) => (
                  // The posters of a row hop one after another.
                  <div key={event._id} className={`live-card grid ${saleState(event) === "on-sale" ? "hop" : ""}`} style={{ "--delay": `${(i % 3) * 140}ms` }}>
                    <EventCard event={event} />
                  </div>
                ))}
              </EventSlider>
            </Reveal>
          )}
        </section>

        {past.length > 0 && (
          <section className="space-y-6">
            <h2 className="section-title">{t("Recently ended")}</h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {past.map((event) => (
                <EventCard key={event._id} event={event} />
              ))}
            </div>
          </section>
        )}

        <section className="rounded-[var(--radius-card)] bg-night text-white p-8 sm:p-12 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="font-display font-medium text-2xl sm:text-3xl">{t("Sell tickets for your event")}</h2>
            <p className="text-white/75 text-sm">
              {t("Publish an event in minutes, take mobile money payments, and follow sales live. Every ticket carries a QR code your team scans at the gate.")}
            </p>
          </div>
          <Link href="/signup" className="btn btn-lg bg-surface text-brand hover:bg-brand-soft">{t("Get started")}</Link>
        </section>
      </div>
    </main>
  );
}
