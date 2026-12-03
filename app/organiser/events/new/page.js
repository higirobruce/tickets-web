"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import EventForm from "@/app/components/EventForm";
import Breadcrumb from "@/app/components/Breadcrumb";
import Loader from "@/app/components/Loader";
import { api } from "@/app/lib/api";

/** A blank form, or one filled from the event named in `?from=` ("Duplicate event"). */
function New() {
  const from = useSearchParams().get("from");
  const [source, setSource] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setSource(null);
    setError(null);
    if (!from) return;
    // The dashboard route also proves the caller manages the event being copied.
    api.get(`/events/${encodeURIComponent(from)}/dashboard`)
      .then((res) => setSource(res.event))
      .catch((err) => setError(`${err.message || err}`));
  }, [from]);

  return (
    <main className="page py-7 space-y-5">
      <Breadcrumb items={[["Events", "/organiser"], ["New event"]]} />
      <h1 className="page-title">New event</h1>
      {source && <div className="notice-warn max-w-4xl">Copied from {source.title}. Set the new dates, check the details, then publish. Nothing is saved until you do.</div>}
      {error && <div role="alert" className="notice-bad max-w-4xl">Could not copy that event: {error}</div>}
      {from && !source && !error ? <Loader /> : <EventForm key={source?._id || "blank"} copyOf={source || undefined} />}
    </main>
  );
}

export default function NewEvent() {
  return (
    <Suspense fallback={null}>
      <New />
    </Suspense>
  );
}
