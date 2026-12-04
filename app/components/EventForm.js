"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { API_URL, api } from "@/app/lib/api";
import PosterUpload from "./PosterUpload";
import { endOf, eventState, managePath } from "@/app/lib/events";
import { useConfirm } from "./Confirm";
import useProviders from "@/app/hooks/useProviders";
import { eventTime, fromDateInput, toDateInput } from "@/app/lib/format";

/** The currencies a ticket can be priced in, each with the country and dialling code shown beside it. */
const CURRENCIES = { BIF: "Burundi +257", USD: "USA +1", EUR: "Europe" };
const emptyPackage = () => ({ title: "", price: "", currency: "BIF", capacity: "", soldOut: false });

/** A typed date and time as plain clock arithmetic, free of time zones. */
const clock = (input) => Date.parse(`${input}Z`);
const asInput = (time) => new Date(time).toISOString().slice(0, 16);

/** The fields a duplicate takes over: everything but the dates, sales and "sold out". */
function packagesOf(source, copy) {
  return source.packages.map((p) => {
    const kept = copy ? { title: p.title, currency: p.currency } : p;
    return { ...emptyPackage(), ...kept, price: String(p.price ?? ""), capacity: p.capacity ?? "" };
  });
}

/** Create or edit an event. Pass `event` to edit, or `copyOf` to start a new one from another. */
export default function EventForm({ event, copyOf }) {
  const router = useRouter();
  const source = event || copyOf;
  const [first, setFirst] = useState(null); // the form as it was opened
  const [form, setForm] = useState({
    title: source?.title || "",
    artist: source?.artist || "",
    location: source?.location || "",
    imageUrl: source?.imageUrl || "",
    description: source?.description || "",
    date: event?.date ? toDateInput(event.date) : "",
    endDate: event?.date ? toDateInput(endOf(event)) : "",
    published: event ? event.published !== false : true,
    packages: source?.packages?.length
      ? packagesOf(source, !event)
      : [{ ...emptyPackage(), title: "Regular" }],
  });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { providers, loading: providersLoading, error: providersError } = useProviders();
  const [ask, asking] = useConfirm();
  if (first === null) setFirst(JSON.stringify(form));
  // Only warn once we actually know the provider list. An empty one means online payment is switched off.
  const unpayable = (currency) =>
    !providersLoading &&
    !providersError &&
    providers.length > 0 &&
    !providers.some((pr) => !pr.currencies?.length || pr.currencies.includes(currency));

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  // Moving the start takes the end along, so the event keeps its length, as in a calendar.
  const setStart = (e) => {
    const date = e.target.value;
    const move = date && form.date && form.endDate;
    setForm({ ...form, date, endDate: move ? asInput(clock(form.endDate) + clock(date) - clock(form.date)) : form.endDate });
  };
  const setPackage = (i, key, value) =>
    setForm({ ...form, packages: form.packages.map((p, idx) => (idx === i ? { ...p, [key]: value } : p)) });

  /** What saving will do that the organiser should be sure of, or null when it is an ordinary change. */
  function question() {
    const name = form.title.trim();
    const live = event && event.published !== false;
    if (!live) {
      return form.published ? { title: `Publish ${name}?`, text: "It appears on the public site and tickets go on sale.", action: "Publish event", back: "Keep editing" } : null;
    }
    if (!form.published) {
      return { title: `Take ${name} off the public site?`, text: "It becomes a draft: nobody can see it or buy tickets until it is published again. Tickets already sold stay valid.", action: "Make it a draft", back: "Keep it public", danger: true };
    }
    const removed = event.packages.filter((p) => !form.packages.some((kept) => kept._id === p._id && kept.title.trim())).map((p) => p.title);
    const moved = form.date !== toDateInput(event.date) || form.location.trim() !== event.location;
    const text = [
      moved && `Buyers are not told of a new date or venue automatically: send them a message from Messages.${eventState(event) === "postponed" ? " A postponed event goes back on sale." : ""}`,
      removed.length && `${removed.join(", ")} will no longer be sold.`,
    ].filter(Boolean);
    return text.length ? { title: `Save these changes to ${name}?`, text: `${text.join(" ")} Tickets already sold stay valid.`, action: "Save changes", back: "Keep editing" } : null;
  }

  async function leave() {
    if (JSON.stringify(form) !== first && (await ask({ title: "Discard your changes?", text: "What you have filled in has not been saved.", action: "Discard", back: "Keep editing", danger: true })) === null) return;
    router.push(event ? managePath(event) : "/organiser");
  }

  async function submit(e) {
    e.preventDefault();
    setError(null);
    if (uploading) return;
    if (!form.title || !form.artist || !form.location || !form.date || !form.endDate || !form.imageUrl) {
      setError("Title, artist, location, start and end time, and a poster are all required.");
      return;
    }
    if (clock(form.endDate) <= clock(form.date)) {
      setError("The event must end after it starts.");
      return;
    }
    if (!event && new Date(fromDateInput(form.endDate)) <= new Date()) {
      setError("This event would already be over. Check its dates.");
      return;
    }
    if (!/^https:\/\//.test(form.imageUrl) && !form.imageUrl.startsWith(`${API_URL}/uploads/`)) {
      setError("A poster web link must start with https://");
      return;
    }
    const packages = form.packages
      .filter((p) => p.title.trim())
      .map((p) => ({
        _id: p._id,
        title: p.title.trim(),
        price: Number(p.price),
        currency: p.currency,
        capacity: p.capacity === "" || p.capacity === null || p.capacity === undefined ? null : Number(p.capacity),
        soldOut: Boolean(p.soldOut),
      }));
    if (packages.length === 0 || packages.some((p) => !(p.price >= 0))) {
      setError("Add at least one package with a name and a price.");
      return;
    }
    const body = {
      title: form.title,
      artist: form.artist,
      location: form.location,
      imageUrl: form.imageUrl,
      description: form.description,
      date: fromDateInput(form.date),
      endDate: fromDateInput(form.endDate),
      published: form.published,
      packages,
      // An admin copying an organiser's event keeps it theirs; the server ignores this from anyone else.
      ...(copyOf?.owner && { owner: copyOf.owner }),
    };
    const asked = question();
    if (asked && (await ask(asked)) === null) return;
    setSaving(true);
    const request = event ? api.put(`/events/${event._id}`, body) : api.post("/events", body);
    request
      .then((saved) => router.push(managePath(saved)))
      .catch((err) => {
        setError(`${err.message || err}`);
        setSaving(false);
      });
  }

  return (
    <>
    <form onSubmit={submit} className="card p-5 sm:p-8 space-y-6 max-w-4xl">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="title" className="label">Event title</label>
          <input id="title" className="input" value={form.title} onChange={set("title")} />
        </div>
        <div>
          <label htmlFor="artist" className="label">Artist or headline act</label>
          <input id="artist" className="input" value={form.artist} onChange={set("artist")} />
        </div>
        <div>
          <label htmlFor="location" className="label">Venue</label>
          <input id="location" className="input" value={form.location} onChange={set("location")} />
        </div>
        <div>
          <label htmlFor="date" className="label">Start date and time</label>
          <input id="date" type="datetime-local" className="input" value={form.date} onChange={setStart} aria-describedby="date-zone" />
          <p id="date-zone" className="mt-1 text-xs text-ink-soft">Time zone: UTC{eventTime(new Date()).format("Z")}</p>
        </div>
        <div>
          <label htmlFor="endDate" className="label">End date and time</label>
          <input id="endDate" type="datetime-local" className="input" value={form.endDate} onChange={set("endDate")} aria-describedby="end-note" />
          <p id="end-note" className="mt-1 text-xs text-ink-soft">Ticket sales close at this time.</p>
        </div>
        <div className="sm:col-span-2">
          {/* The upload finishes later, so it must not overwrite what was typed meanwhile. */}
          <PosterUpload value={form.imageUrl} onChange={(imageUrl) => setForm((current) => ({ ...current, imageUrl }))} onBusy={setUploading} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="description" className="label">Description (optional)</label>
          <textarea id="description" className="input min-h-28" value={form.description} onChange={set("description")} placeholder="Line-up, doors open, dress code, anything buyers should know." />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-medium">Ticket packages</h2>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setForm({ ...form, packages: [...form.packages, emptyPackage()] })}>
            Add package
          </button>
        </div>
        <div className="hidden lg:grid grid-cols-12 gap-2 text-xs text-ink-soft px-1">
          <div className="col-span-3">Name</div>
          <div className="col-span-2">Price</div>
          <div className="col-span-3">Currency</div>
          <div className="col-span-2">Capacity</div>
          <div className="col-span-1">Sold out</div>
        </div>
        {form.packages.map((p, i) => (
          <div key={i} className="grid grid-cols-12 gap-2 items-end lg:items-center rounded-[var(--radius-control)] ring-1 ring-mist p-3 lg:p-0 lg:ring-0">
            <div className="col-span-12 lg:col-span-3">
              <span aria-hidden="true" className="label lg:hidden">Name</span>
              <input aria-label="Package name" className="input" value={p.title} placeholder="VIP" onChange={(e) => setPackage(i, "title", e.target.value)} />
            </div>
            <div className="col-span-6 lg:col-span-2">
              <span aria-hidden="true" className="label lg:hidden">Price</span>
              <input aria-label="Price" type="number" min="0" className="input" value={p.price} placeholder="5000" onChange={(e) => setPackage(i, "price", e.target.value)} />
            </div>
            <div className="col-span-12 lg:col-span-3 max-lg:order-1">
              <span aria-hidden="true" className="label lg:hidden">Currency</span>
              <select aria-label="Currency" className="input" value={p.currency} onChange={(e) => setPackage(i, "currency", e.target.value)}>
                {/* A package saved earlier in another currency keeps it until changed. */}
                {Object.entries(CURRENCIES).map(([code, place]) => <option key={code} value={code}>{`${code} (${place})`}</option>)}
                {!CURRENCIES[p.currency] && <option value={p.currency}>{p.currency}</option>}
              </select>
            </div>
            <div className="col-span-6 lg:col-span-2">
              <span aria-hidden="true" className="label lg:hidden">Capacity</span>
              <input aria-label="Capacity" type="number" min={p.sold || 0} className="input" value={p.capacity} placeholder="∞" title={p.sold ? `${p.sold} already sold` : "Leave empty for unlimited"} onChange={(e) => setPackage(i, "capacity", e.target.value)} />
            </div>
            <label className="col-span-4 lg:col-span-1 max-lg:order-2 flex h-10 items-center lg:justify-center gap-2 text-sm">
              <input type="checkbox" aria-label="Sold out" className="size-4" checked={Boolean(p.soldOut)} onChange={(e) => setPackage(i, "soldOut", e.target.checked)} />
              <span aria-hidden="true" className="lg:hidden">Sold out</span>
            </label>
            <button type="button" aria-label="Remove package" className="col-span-2 lg:col-span-1 max-lg:order-2 flex h-10 items-center justify-center text-ink-soft hover:text-bad cursor-pointer" onClick={() => setForm({ ...form, packages: form.packages.filter((_, idx) => idx !== i) })}>
              <XMarkIcon className="w-5 h-5" />
            </button>
            {unpayable(p.currency) && (
              <div className="col-span-12 max-lg:order-3 notice-warn text-xs py-1">
                No online payment method accepts {p.currency} on this installation
              </div>
            )}
          </div>
        ))}
      </div>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} />
        <span>
          <span className="font-semibold">Published</span>
          <span className="block text-ink-soft">Unticked, the event is a draft: only you can see it, and nobody can buy tickets yet.</span>
        </span>
      </label>

      {error && <div role="alert" className="notice-bad">{error}</div>}

      <div className="flex gap-3">
        <button type="submit" disabled={saving || uploading} className="btn-primary">
          {uploading ? "Uploading poster..." : saving ? "Saving..." : event ? "Save changes" : form.published ? "Publish event" : "Save draft"}
        </button>
        <button type="button" className="btn-ghost" onClick={leave}>
          Cancel
        </button>
      </div>
    </form>
    {asking}
    </>
  );
}
