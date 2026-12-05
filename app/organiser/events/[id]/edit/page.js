"use client";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import EventForm from "@/app/components/EventForm";
import Breadcrumb from "@/app/components/Breadcrumb";
import Loader from "@/app/components/Loader";
import { api } from "@/app/lib/api";
import { managePath } from "@/app/lib/events";
import { useT } from "@/app/lib/i18n/client";

export default function EditEvent() {
  const t = useT();
  const { id } = useParams();
  const router = useRouter();
  const [event, setEvent] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    // The dashboard route also proves the caller manages the event.
    api.get(`/events/${id}/dashboard`)
      .then((res) => {
        setEvent(res.event);
        if (res.event.slug && res.event.slug !== id) router.replace(`${managePath(res.event)}/edit`);
      })
      .catch((err) => setError(`${err.message || err}`));
  }, [id]);

  return (
    <main className="page py-7 space-y-5">
      <Breadcrumb items={[[t("Events"), "/organiser"], ...(event ? [[event.title, managePath(event)]] : []), [t("Edit")]]} />
      <h1 className="page-title">{t("Edit event")}</h1>
      {error && <div className="notice-bad">{error}</div>}
      {!event && !error && <Loader />}
      {event && <EventForm event={event} />}
    </main>
  );
}
