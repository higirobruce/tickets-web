"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Loader from "@/app/components/Loader";
import Message from "@/app/components/Message";
import Breadcrumb from "@/app/components/Breadcrumb";
import { EventStatus, MoreMenu, useEventActions } from "@/app/components/EventControls";
import EventTabs, { EVENT_TABS } from "@/app/components/EventTabs";
import EventOverview from "@/app/components/EventOverview";
import EventPackages from "@/app/components/EventPackages";
import EventStaff from "@/app/components/EventStaff";
import TicketList from "@/app/components/TicketList";
import { AttendeeDownload, ComplimentaryTickets, MessageHolders } from "@/app/components/OrganiserTools";
import { api } from "@/app/lib/api";
import { eventPath, managePath } from "@/app/lib/events";

function Dashboard({ data, refreshedAt, load }) {
  const { event, totals, byPackage } = data;
  const actions = useEventActions(event, load);
  const asked = useSearchParams().get("tab");
  const tab = EVENT_TABS.some(([id]) => id === asked) && asked !== "badges" ? asked : "overview";

  return (
    <main className="page py-7 space-y-5">
      <Breadcrumb items={[["Events", "/organiser"], [event.title]]} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="page-title break-words">{event.title}</h1>
          <div className="mt-1 text-[15px] text-ink-soft">{[event.location, event.artist].filter(Boolean).join(" · ")}</div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {event.published !== false && !event.offSale && <Link href={eventPath(event)} className="btn-ghost">Public page</Link>}
          <Link href={`${managePath(event)}/edit`} className="btn-primary">Edit event</Link>
          <MoreMenu event={event} actions={actions} />
        </div>
      </div>

      {event.published === false && <div className="notice-warn">This event is a draft: only you can see it, and nobody can buy tickets yet.</div>}
      {event.offSale && (
        <div className="notice-warn">The organiser of this event is not active, so it is off sale and off the public site. Tickets already sold stay valid.</div>
      )}

      <EventStatus event={event} actions={actions} refreshedAt={refreshedAt} onRefresh={load} />
      {actions.dialog}
      <EventTabs base={managePath(event)} current={tab} />

      {tab === "overview" && <EventOverview event={event} totals={totals} byPackage={byPackage} />}
      {tab === "packages" && <EventPackages event={event} byPackage={byPackage} />}
      {tab === "attendees" && (
        <div className="space-y-4">
          <AttendeeDownload event={event} />
          <TicketList event={event._id} refreshedAt={refreshedAt} />
        </div>
      )}
      {tab === "complimentary" && <ComplimentaryTickets event={event} onChanged={load} />}
      {tab === "messages" && <MessageHolders event={event} />}
      {tab === "staff" && <EventStaff event={event} />}
    </main>
  );
}

export default function EventDashboard() {
  const { id } = useParams();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refreshedAt, setRefreshedAt] = useState(null);

  function load() {
    return api.get(`/events/${id}/dashboard`)
      .then((res) => {
        setData(res);
        setRefreshedAt(new Date());
        // An old bookmark with a database id moves to the event's own address.
        if (res.event.slug && res.event.slug !== id) router.replace(`${managePath(res.event)}${window.location.search}`);
      })
      .catch((err) => setError(`${err.message || err}`));
  }

  useEffect(() => {
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [id]);

  if (error) {
    return (
      <Message title="Dashboard unavailable" text={error}>
        <Link href="/organiser" className="btn-primary">Events</Link>
      </Message>
    );
  }
  if (!data) return <main className="page py-8"><Loader /></main>;
  return <Dashboard data={data} refreshedAt={refreshedAt} load={load} />;
}
