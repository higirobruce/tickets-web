import { notFound, permanentRedirect } from "next/navigation";
import EventHero from "@/app/components/EventHero";
import PurchasePanel from "@/app/components/PurchasePanel";
import PaymentMethods from "@/app/components/PaymentMethods";
import TicketCheck from "@/app/components/TicketCheck";
import WhereToBuy from "@/app/components/WhereToBuy";
import { eventPath, fromPrice, saleState } from "@/app/lib/events";
import { getT } from "@/app/lib/i18n/server";
import { fetchPublic } from "@/app/lib/server-api";

export const dynamic = "force-dynamic";

async function loadEvent(slug) {
  if (!/^[a-z0-9-]+$/i.test(slug)) return null;
  return fetchPublic(`/events/${slug}`);
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const event = await loadEvent(slug);
  const t = await getT();
  if (!event) return { title: t("Event not found") };
  const price = fromPrice(event, t);
  const description = [
    t("{date} at {place}.", { date: t.date(event.date), place: event.location }),
    price ? t("Tickets from {price}.", { price }) : "",
    t("Get your ticket by SMS on TikEventz."),
  ].filter(Boolean).join(" ");
  return {
    title: event.title,
    description,
    openGraph: { title: event.title, description, images: event.imageUrl ? [{ url: event.imageUrl }] : [] },
    twitter: { card: "summary_large_image", title: event.title, description, images: event.imageUrl ? [event.imageUrl] : [] },
  };
}

export default async function EventPage({ params }) {
  const { slug } = await params;
  const event = await loadEvent(slug);
  if (!event) notFound();
  // Links shared with the database id, or typed in other capitals, move to the event's one address.
  if (event.slug && event.slug !== slug) permanentRedirect(eventPath(event));
  // While online payment is off, buyers are sent to agents. No answer leaves the checkout, which the API guards.
  const selling = await fetchPublic(`/events/${slug}/sellers`);
  const online = selling?.online !== false;
  const fromAgents = !online && saleState(event) === "on-sale";
  const t = await getT();

  return (
    <main className="page py-6 space-y-8">
      <EventHero event={event} />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px] items-start">
        <section className="space-y-4">
          <h2 className="section-title">{t("About this event")}</h2>
          {event.description ? (
            <p className="whitespace-pre-line text-ink-soft">{event.description}</p>
          ) : (
            <p className="text-ink-soft">
              {event.artist ? t("{artist} live at {place}.", { artist: event.artist, place: event.location }) : t("At {place}.", { place: event.location })} {t("Doors open before the start time shown; bring the QR code from your SMS or this site to the gate.")}
            </p>
          )}
          {/* The third column never gets so narrow that the two payment logos stack. */}
          <dl className="grid sm:grid-cols-[1fr_1fr_minmax(192px,1fr)] gap-3 text-sm">
            <div className="card p-4"><dt className="text-ink-soft">{t("Date and time")}</dt><dd className="font-medium">{t.date(event.date)}</dd></div>
            <div className="card p-4"><dt className="text-ink-soft">{t("Venue")}</dt><dd className="font-medium">{event.location}</dd></div>
            <div className="card p-4"><dt className="text-ink-soft">{t("Accepted payment methods")}</dt><dd className="font-medium"><PaymentMethods /></dd></div>
          </dl>
        </section>
        {/* On a phone the points of sale and the ticket check come after the tickets; on a wide screen, under the details. */}
        <div className="lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:row-span-2">
          <PurchasePanel event={event} online={online} />
        </div>
        <div className="space-y-6 lg:col-start-1">
          {fromAgents && <WhereToBuy points={selling.points || []} />}
          <TicketCheck event={event} />
        </div>
      </div>
    </main>
  );
}
