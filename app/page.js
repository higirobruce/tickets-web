import Link from "next/link";
import EventCard from "./components/EventCard";
import PosterImage from "./components/PosterImage";
import { fetchPublic } from "./lib/server-api";
import { eventTime } from "./lib/format";
import { saleState } from "./lib/events";

export const dynamic = "force-dynamic";

export default async function Home() {
  const events = (await fetchPublic("/events")) || [];
  const upcoming = events
    .filter((e) => saleState(e) !== "past")
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  const past = events
    .filter((e) => saleState(e) === "past")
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
              Tickets by SMS, entry by QR code
            </span>
            <h1 className="text-4xl sm:text-5xl leading-[1.12]">
              Concerts and events in Rwanda. Pay with MoMo, walk in with a QR code.
            </h1>
            <p className="text-ink-soft max-w-prose">
              Pick an event, choose a package and pay from your phone. Your ticket arrives by SMS and is checked at the gate in a second.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="#events" className="btn-primary btn-lg">Browse events</a>
              <Link href="/signup" className="btn-ghost btn-lg">Sell tickets</Link>
            </div>
          </div>
          {next && (
            <Link href={`/events/${next._id}`} className="group relative block aspect-[4/3] overflow-hidden rounded-[var(--radius-card)] bg-night text-white">
              <PosterImage src={next.imageUrl} priority sizes="(min-width: 1024px) 45vw, 100vw" className="transition-transform duration-500 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-night via-night/40 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 space-y-1">
                <span className="chip bg-gold text-night">Next up · {eventTime(next.date).format("ddd D MMM")}</span>
                <div className="font-display font-medium text-2xl line-clamp-2">{next.title}</div>
                <div className="text-sm text-white/85 truncate">{next.location}</div>
              </div>
            </Link>
          )}
        </div>
      </section>

      <div className="page py-12 space-y-14">
        <section id="events" className="scroll-mt-24 space-y-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="section-title">Upcoming events</h2>
            <span className="text-sm text-ink-soft whitespace-nowrap">{onSale.length} on sale</span>
          </div>
          {upcoming.length === 0 && (
            <div className="card p-10 text-center text-ink-soft">
              Nothing on sale right now. Organising something?{" "}
              <Link href="/signup" className="link">Sell your tickets here.</Link>
            </div>
          )}
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {upcoming.map((event) => (
              <EventCard key={event._id} event={event} />
            ))}
          </div>
        </section>

        {past.length > 0 && (
          <section className="space-y-6">
            <h2 className="section-title">Recently ended</h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {past.map((event) => (
                <EventCard key={event._id} event={event} />
              ))}
            </div>
          </section>
        )}

        <section className="rounded-[var(--radius-card)] bg-night text-white p-8 sm:p-12 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="font-display font-medium text-2xl sm:text-3xl">Sell tickets for your event</h2>
            <p className="text-white/75 text-sm">
              Publish an event in minutes, take mobile money payments, and follow sales live. Every ticket carries a QR code your team scans at the gate.
            </p>
          </div>
          <Link href="/signup" className="btn btn-lg bg-surface text-brand hover:bg-brand-soft">Get started</Link>
        </section>
      </div>
    </main>
  );
}
