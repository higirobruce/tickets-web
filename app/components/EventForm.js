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
import { msg } from "../lib/i18n/core";
import { useT } from "../lib/i18n/client";

/** The currencies a ticket can be priced in, each with the country and dialling code shown beside it. */
const CURRENCIES = { BIF: msg("Burundi +257"), USD: msg("USA +1"), EUR: msg("Europe") };
const emptyPackage = () => ({ title: "", price: "", currency: "BIF", capacity: "", admits: "", soldOut: false });
/** People admitted per ticket, shown once it matters: set above one, or asked for. */
const showsAdmits = (p) => Boolean(p.showAdmits) || (p.admits !== "" && p.admits != null && Number(p.admits) > 1);

/** A typed date and time as plain clock arithmetic, free of time zones. */
const clock = (input) => Date.parse(`${input}Z`);
const asInput = (time) => new Date(time).toISOString().slice(0, 16);

/** The fields a duplicate takes over: everything but the dates, sales and "sold out". */
function packagesOf(source, copy) {
  return source.packages.map((p) => {
    const kept = copy ? { title: p.title, currency: p.currency } : p;
    return { ...emptyPackage(), ...kept, price: String(p.price ?? ""), capacity: p.capacity ?? "", admits: p.admits ?? "" };
  });
}

/** Create or edit an event. Pass `event` to edit, or `copyOf` to start a new one from another. */
export default function EventForm({ event, copyOf }) {
  const t = useT();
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
      : [{ ...emptyPackage(), title: t("Regular") }],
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
      return form.published ? { title: t("Publish {name}?", { name }), text: t("It appears on the public site and tickets go on sale."), action: t("Publish event"), back: t("Keep editing") } : null;
    }
    if (!form.published) {
      return { title: t("Take {name} off the public site?", { name }), text: t("It becomes a draft: nobody can see it or buy tickets until it is published again. Tickets already sold stay valid."), action: t("Make it a draft"), back: t("Keep it public"), danger: true };
    }
    const removed = event.packages.filter((p) => !form.packages.some((kept) => kept._id === p._id && kept.title.trim())).map((p) => p.title);
    const moved = form.date !== toDateInput(event.date) || form.location.trim() !== event.location;
    const text = [
      moved && t("Buyers are not told of a new date or venue automatically: send them a message from Messages."),
      moved && eventState(event) === "postponed" && t("A postponed event goes back on sale."),
      removed.length && t("No longer sold: {packages}.", { packages: removed.join(", ") }),
    ].filter(Boolean);
    return text.length ? { title: t("Save these changes to {name}?", { name }), text: `${text.join(" ")} ${t("Tickets already sold stay valid.")}`, action: t("Save changes"), back: t("Keep editing") } : null;
  }

  async function leave() {
    if (JSON.stringify(form) !== first && (await ask({ title: t("Discard your changes?"), text: t("What you have filled in has not been saved."), action: t("Discard"), back: t("Keep editing"), danger: true })) === null) return;
    router.push(event ? managePath(event) : "/organiser");
  }

  async function submit(e) {
    e.preventDefault();
    setError(null);
    if (uploading) return;
    if (!form.title || !form.artist || !form.location || !form.date || !form.endDate || !form.imageUrl) {
      setError(t("Title, artist, location, start and end time, and a poster are all required."));
      return;
    }
    if (clock(form.endDate) <= clock(form.date)) {
      setError(t("The event must end after it starts."));
      return;
    }
    if (!event && new Date(fromDateInput(form.endDate)) <= new Date()) {
      setError(t("This event would already be over. Check its dates."));
      return;
    }
    if (!/^https:\/\//.test(form.imageUrl) && !form.imageUrl.startsWith(`${API_URL}/uploads/`)) {
      setError(t("A poster web link must start with https://"));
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
        // Null says "one person", and clears what was set; leaving it out would keep what was saved.
        admits: p.admits === "" || p.admits === null || p.admits === undefined ? null : Number(p.admits),
        soldOut: Boolean(p.soldOut),
      }));
    if (packages.some((p) => p.admits !== null && !(Number.isInteger(p.admits) && p.admits >= 1 && p.admits <= 100))) {
      setError(t("People admitted per ticket must be a whole number from 1 to 100."));
      return;
    }
    if (packages.length === 0 || packages.some((p) => !(p.price >= 0))) {
      setError(t("Add at least one package with a name and a price."));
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
          <label htmlFor="title" className="label">{t("Event title")}</label>
          <input id="title" className="input" value={form.title} onChange={set("title")} />
        </div>
        <div>
          <label htmlFor="artist" className="label">{t("Artist or headline act")}</label>
          <input id="artist" className="input" value={form.artist} onChange={set("artist")} />
        </div>
        <div>
          <label htmlFor="location" className="label">{t("Venue")}</label>
          <input id="location" className="input" value={form.location} onChange={set("location")} />
        </div>
        <div>
          <label htmlFor="date" className="label">{t("Start date and time")}</label>
          <input id="date" type="datetime-local" className="input" value={form.date} onChange={setStart} aria-describedby="date-zone" />
          <p id="date-zone" className="mt-1 text-xs text-ink-soft">{t("Time zone: UTC{offset}", { offset: eventTime(new Date()).format("Z") })}</p>
        </div>
        <div>
          <label htmlFor="endDate" className="label">{t("End date and time")}</label>
          <input id="endDate" type="datetime-local" className="input" value={form.endDate} onChange={set("endDate")} aria-describedby="end-note" />
          <p id="end-note" className="mt-1 text-xs text-ink-soft">{t("Ticket sales close at this time.")}</p>
        </div>
        <div className="sm:col-span-2">
          {/* The upload finishes later, so it must not overwrite what was typed meanwhile. */}
          <PosterUpload value={form.imageUrl} onChange={(imageUrl) => setForm((current) => ({ ...current, imageUrl }))} onBusy={setUploading} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="description" className="label">{t("Description (optional)")}</label>
          <textarea id="description" className="input min-h-28" value={form.description} onChange={set("description")} placeholder={t("Line-up, doors open, dress code, anything buyers should know.")} />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-medium">{t("Ticket packages")}</h2>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setForm({ ...form, packages: [...form.packages, emptyPackage()] })}>
            {t("Add package")}
          </button>
        </div>
        <div className="hidden lg:grid grid-cols-12 gap-2 text-xs text-ink-soft px-1">
          <div className="col-span-3">{t("Name")}</div>
          <div className="col-span-2">{t("Price")}</div>
          <div className="col-span-3">{t("Currency")}</div>
          <div className="col-span-2">{t("Capacity")}</div>
          <div className="col-span-1">{t("Sold out")}</div>
        </div>
        {form.packages.map((p, i) => (
          <div key={i} className="grid grid-cols-12 gap-2 items-end lg:items-center rounded-[var(--radius-control)] ring-1 ring-mist p-3 lg:p-0 lg:ring-0">
            <div className="col-span-12 lg:col-span-3">
              <span aria-hidden="true" className="label lg:hidden">{t("Name")}</span>
              <input aria-label={t("Package name")} className="input" value={p.title} placeholder="VIP" onChange={(e) => setPackage(i, "title", e.target.value)} />
            </div>
            <div className="col-span-6 lg:col-span-2">
              <span aria-hidden="true" className="label lg:hidden">{t("Price")}</span>
              <input aria-label={t("Price")} type="number" min="0" className="input" value={p.price} placeholder="5000" onChange={(e) => setPackage(i, "price", e.target.value)} />
            </div>
            <div className="col-span-12 lg:col-span-3 max-lg:order-1">
              <span aria-hidden="true" className="label lg:hidden">{t("Currency")}</span>
              <select aria-label={t("Currency")} className="input" value={p.currency} onChange={(e) => setPackage(i, "currency", e.target.value)}>
                {/* A package saved earlier in another currency keeps it until changed. */}
                {Object.entries(CURRENCIES).map(([code, place]) => <option key={code} value={code}>{`${code} (${t(place)})`}</option>)}
                {!CURRENCIES[p.currency] && <option value={p.currency}>{p.currency}</option>}
              </select>
            </div>
            <div className="col-span-6 lg:col-span-2">
              <span aria-hidden="true" className="label lg:hidden">{t("Capacity")}</span>
              <input aria-label={t("Capacity")} type="number" min={p.sold || 0} className="input" value={p.capacity} placeholder="∞" title={p.sold ? t.n(p.sold, "{count} already sold", "{count} already sold") : t("Leave empty for unlimited")} onChange={(e) => setPackage(i, "capacity", e.target.value)} />
            </div>
            <label className="col-span-4 lg:col-span-1 max-lg:order-2 flex h-10 items-center lg:justify-center gap-2 text-sm">
              <input type="checkbox" aria-label={t("Sold out")} className="size-4" checked={Boolean(p.soldOut)} onChange={(e) => setPackage(i, "soldOut", e.target.checked)} />
              <span aria-hidden="true" className="lg:hidden">{t("Sold out")}</span>
            </label>
            <button type="button" aria-label={t("Remove package")} className="col-span-2 lg:col-span-1 max-lg:order-2 flex h-10 items-center justify-center text-ink-soft hover:text-bad cursor-pointer" onClick={() => setForm({ ...form, packages: form.packages.filter((_, idx) => idx !== i) })}>
              <XMarkIcon className="w-5 h-5" />
            </button>
            {showsAdmits(p) ? (
              <div className="col-span-12 max-lg:order-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                <label htmlFor={`admits-${i}`} className="text-ink-soft">{t("People admitted per ticket")}</label>
                <input id={`admits-${i}`} type="number" min="1" max="100" className="input !w-20" value={p.admits} placeholder="1" onChange={(e) => setPackage(i, "admits", e.target.value)} />
                <span className="text-xs text-ink-soft">{t("A table or group ticket lets in this many people, one scan at a time. Leave it at 1 for a ticket for one person.")}</span>
              </div>
            ) : (
              <div className="col-span-12 max-lg:order-3 -mt-1">
                <button type="button" className="link text-xs cursor-pointer" onClick={() => setPackage(i, "showAdmits", true)}>{t("Admits more than one person?")}</button>
              </div>
            )}
            {unpayable(p.currency) && (
              <div className="col-span-12 max-lg:order-3 notice-warn text-xs py-1">
                {t("No online payment method accepts {currency} on this installation", { currency: p.currency })}
              </div>
            )}
          </div>
        ))}
      </div>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} />
        <span>
          <span className="font-semibold">{t("Published")}</span>
          <span className="block text-ink-soft">{t("Unticked, the event is a draft: only you can see it, and nobody can buy tickets yet.")}</span>
        </span>
      </label>

      {error && <div role="alert" className="notice-bad">{error}</div>}

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={saving || uploading} className="btn-primary">
          {uploading ? t("Uploading poster...") : saving ? t("Saving...") : event ? t("Save changes") : form.published ? t("Publish event") : t("Save draft")}
        </button>
        <button type="button" className="btn-ghost" onClick={leave}>
          {t("Cancel")}
        </button>
      </div>
    </form>
    {asking}
    </>
  );
}
