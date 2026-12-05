"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Loader from "@/app/components/Loader";
import Message from "@/app/components/Message";
import Breadcrumb from "@/app/components/Breadcrumb";
import { EventStatus, MoreMenu, useEventActions } from "@/app/components/EventControls";
import EventTabs, { EVENT_TABS, TAB_RIGHT } from "@/app/components/EventTabs";
import NoAccess from "@/app/components/NoAccess";
import useUser from "@/app/hooks/useUser";
import { may } from "@/app/lib/rights";
import EventOverview from "@/app/components/EventOverview";
import EventPackages from "@/app/components/EventPackages";
import EventStaff from "@/app/components/EventStaff";
import TicketList from "@/app/components/TicketList";
import { AttendeeDownload, ComplimentaryTickets, MessageHolders } from "@/app/components/OrganiserTools";
import { api } from "@/app/lib/api";
import { eventPath, managePath } from "@/app/lib/events";
import { useT } from "@/app/lib/i18n/client";

function Dashboard({ data, refreshedAt, load }) {
  const t = useT();
  const { event, totals, byPackage } = data;
  const actions = useEventActions(event, load);
  const user = useUser();
  const manages = may(user, "events.manage");
  const asked = useSearchParams().get("tab");
  const tab = EVENT_TABS.some(([id]) => id === asked) && asked !== "badges" ? asked : "overview";
  const router = useRouter();
  const [issued, setIssued] = useState(null); // what to say above the list about free tickets just made
  const issuedBox = useRef(null);

  // Free tickets are shown where they now are, at the top of the list, ready to print.
  const showIssued = (message) => {
    setIssued(message);
    load();
    router.push(`${managePath(event)}?tab=attendees`, { scroll: false });
  };
  // Said once: gone as soon as the person moves on from the list.
  useEffect(() => {
    if (tab === "attendees") issuedBox.current?.scrollIntoView({ block: "nearest" });
    else setIssued(null);
  }, [tab]);

  return (
    <main className="page py-7 space-y-5">
      <Breadcrumb items={[[t("Events"), "/organiser"], [event.title]]} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="page-title break-words">{event.title}</h1>
          <div className="mt-1 text-[15px] text-ink-soft">{[event.location, event.artist].filter(Boolean).join(" · ")}</div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {event.published !== false && !event.offSale && <Link href={eventPath(event)} className="btn-ghost">{t("Public page")}</Link>}
          {manages && <Link href={`${managePath(event)}/edit`} className="btn-primary">{t("Edit event")}</Link>}
          {manages && <MoreMenu event={event} actions={actions} />}
        </div>
      </div>

      {event.published === false && <div className="notice-warn">{t("This event is a draft: only you can see it, and nobody can buy tickets yet.")}</div>}
      {event.offSale && (
        <div className="notice-warn">{t("The organiser of this event is not active, so it is off sale and off the public site. Tickets already sold stay valid.")}</div>
      )}

      <EventStatus event={event} actions={actions} refreshedAt={refreshedAt} onRefresh={load} manages={manages} />
      {actions.dialog}
      <EventTabs base={managePath(event)} current={tab} />

      {!user ? null : !may(user, TAB_RIGHT[tab]) ? <NoAccess inline /> : (
        <>
        {tab === "overview" && <EventOverview event={event} totals={totals} byPackage={byPackage} />}
        {tab === "packages" && <EventPackages event={event} byPackage={byPackage} />}
        {tab === "attendees" && (
          <div className="space-y-4">
            {issued && (
              <div ref={issuedBox} role="status" className="notice-ok scroll-mt-24 flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words">{issued}</span>
                <Link href={`${managePath(event)}?tab=complimentary`} scroll={false} className="link">{t("Issue more tickets")}</Link>
              </div>
            )}
            <AttendeeDownload event={event} />
            <TicketList event={event._id} refreshedAt={refreshedAt} />
          </div>
        )}
        {tab === "complimentary" && <ComplimentaryTickets event={event} onIssued={showIssued} />}
        {tab === "messages" && <MessageHolders event={event} />}
        {tab === "staff" && <EventStaff event={event} />}
        </>
      )}
    </main>
  );
}

export default function EventDashboard() {
  const t = useT();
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
      <Message title={t("Dashboard unavailable")} text={error}>
        <Link href="/organiser" className="btn-primary">{t("Events")}</Link>
      </Message>
    );
  }
  if (!data) return <main className="page py-8"><Loader /></main>;
  return <Dashboard data={data} refreshedAt={refreshedAt} load={load} />;
}
