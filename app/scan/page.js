"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircleIcon, ExclamationTriangleIcon, XCircleIcon } from "@heroicons/react/24/solid";
import Admin from "../admin/page";
import QrScanner from "../components/QrScanner";
import AuthShell from "../components/AuthShell";
import Loader from "../components/Loader";
import Message from "../components/Message";
import { EVENT_STATES, endOf, eventState, isOver } from "../lib/events";
import { msg } from "../lib/i18n/core";
import { useT } from "../lib/i18n/client";
import { SearchField } from "../components/ListTools";
import AuthImage from "../components/AuthImage";
import { looksLikeBadge, orgName, zonesShown } from "../lib/badges";
import { ticketRef } from "../lib/tickets";
import { beep, enableSound } from "../lib/beep";
import { api } from "../lib/api";
import { getSession, onSessionChange } from "../lib/session";
import NoAccess from "../components/NoAccess";
import AdmitPeople from "../components/AdmitPeople";
import { may } from "../lib/rights";

const SOON_MS = 24 * 60 * 60 * 1000;
const COUNT_EVERY_MS = 30000;
const remember = (user) => `tikeventz.scan.event.${user.email}`;
const SOUND_KEY = "tikeventz.scan.sound";

/** Under way now, or starting within a day: what a gate is most likely working. */
const soon = (event) => eventState(event) === "ongoing" || new Date(event.date).getTime() - Date.now() < SOON_MS;

/** How each outcome looks: its colour, a symbol and words, so nothing depends on colour alone. */
const LOOKS = {
  ok: { panel: "bg-ok/95 text-white", Icon: CheckCircleIcon, text: "text-ok", tone: "ok", muted: "text-white/85" },
  warn: { panel: "bg-gold text-night", Icon: ExclamationTriangleIcon, text: "text-warn", tone: "warn", muted: "text-night/80" },
  bad: { panel: "bg-bad/95 text-white", Icon: XCircleIcon, text: "text-bad", tone: "bad", muted: "text-white/85" },
};

/**
 * What a refusal from the server means at the gate. The server names the reason in `refusal`, so the
 * heading does not depend on the language of its sentence.
 */
const REFUSALS = {
  used: msg("Already used"),
  revoked: msg("Badge revoked"),
  "other-event": msg("Wrong event"),
  "not-assigned": msg("Not your event"),
  "too-many": msg("Not enough entries left"),
  reversed: msg("Cancelled ticket"),
  early: msg("Entry not open yet"),
  ended: msg("Event ended"),
  cancelled: msg("Event cancelled"),
  postponed: msg("Event postponed"),
};

function refusal(t, err, unknown = msg("Unknown ticket")) {
  const reason = err.data?.refusal;
  const title = reason === "unknown" ? unknown : REFUSALS[reason] || msg("Not admitted");
  return { kind: reason === "used" ? "warn" : "bad", title: t(title), detail: `${err.message || err}` };
}

/** What a refusal of a staff badge means at the gate; the server names the person when it knows them. */
function badgeRefusal(t, err) {
  const badge = err.data?.badge;
  const base = badge ? { badge, logTitle: t("Staff · {name}", { name: badge.fullName }) } : {};
  return { ...base, ...refusal(t, err, msg("Unknown badge")) };
}

function EventButton({ event, onChoose }) {
  const t = useT();
  const state = EVENT_STATES[eventState(event)];
  return (
    <button type="button" onClick={() => onChoose(event)} className="card w-full p-4 text-left flex items-start justify-between gap-3 cursor-pointer hover:ring-2 hover:ring-brand/60">
      <span className="min-w-0 space-y-0.5">
        <span className="block font-display font-medium text-lg break-words">{event.title}</span>
        <span className="block text-sm text-ink-soft">{t.range(event.date, endOf(event))}</span>
        {event.location && <span className="block text-sm text-ink-soft break-words">{event.location}</span>}
      </span>
      <span className={`${state.chip} shrink-0`}>{t(state.label)}</span>
    </button>
  );
}

/** Pick the event this gate is for. Nothing is scanned until one is chosen. */
function Choose({ events, onChoose }) {
  const t = useT();
  const [text, setText] = useState("");
  const needle = text.trim().toLowerCase();
  const shown = needle ? events.filter((e) => [e.title, e.location].filter(Boolean).join(" ").toLowerCase().includes(needle)) : events;
  const main = shown.filter(soon);
  const other = shown.filter((e) => !soon(e));
  const list = (items) => <div className="space-y-3">{items.map((e) => <EventButton key={e._id} event={e} onChoose={onChoose} />)}</div>;
  return (
    <section aria-label={t("Choose an event")} className="space-y-4">
      <div className="space-y-1">
        <h2 className="font-display font-medium text-xl">{t("Which event are you scanning?")}</h2>
        <p className="text-sm text-ink-soft">{t("Tickets for any other event will be refused.")}</p>
      </div>
      {events.length > 8 && <SearchField id="scan-event-search" value={text} onChange={setText} placeholder={t("Event name or place")} />}
      {shown.length === 0 && <p className="text-sm text-ink-soft">{t("No event matches.")}</p>}
      {main.length > 0 && list(main)}
      {other.length > 0 && (
        <details open={main.length === 0 || Boolean(needle)} className="space-y-3">
          <summary className="cursor-pointer text-sm font-medium text-brand">{main.length ? t("Other events ({count})", { count: other.length }) : t("Events")}</summary>
          <div className="pt-3">{list(other)}</div>
        </details>
      )}
    </section>
  );
}

/** Tickets admitted of tickets sold; for an event with tickets that admit several people, people in of places. */
function Counter({ count }) {
  const t = useT();
  if (!count) return <div className="h-5" aria-hidden="true" />;
  const people = count.seats !== undefined;
  const done = people ? count.entered : count.admitted;
  const of = people ? count.seats : count.total;
  const share = of ? Math.min(100, Math.round((done / of) * 100)) : 0;
  return (
    <div className="space-y-1.5">
      <p className="text-sm">
        {of
          ? people
            ? t("People in: {admitted} of {total}", { admitted: <strong className="tabular-nums">{t.num(done)}</strong>, total: t.num(of) })
            : t.n(of, "{admitted} admitted of {total} ticket", "{admitted} admitted of {total} tickets", { admitted: <strong className="tabular-nums">{t.num(done)}</strong>, total: t.num(of) })
          : t("No tickets sold yet")}
      </p>
      <div role="progressbar" aria-label={t("Admitted")} aria-valuemin={0} aria-valuemax={of} aria-valuenow={done} className="h-2 rounded-full bg-mist overflow-hidden">
        <div className="h-full bg-ok transition-[width]" style={{ width: `${share}%` }} />
      </div>
    </div>
  );
}

/**
 * Gate scanner for staff, organisers and admins. Choose the event, then point the camera at ticket QR
 * codes (or type the code): each is admitted in one call, with a big result and the running count.
 */
export default function ScanPage() {
  const t = useT();
  const [user, setUser] = useState(undefined);
  const [events, setEvents] = useState(null);
  const [chosen, setChosen] = useState(null); // an event id
  const [count, setCount] = useState(null);
  const [result, setResult] = useState(null); // { kind, title, detail }
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const [choice, setChoice] = useState(null); // a ticket that admits several people, waiting for how many
  const [log, setLog] = useState([]);
  const [sound, setSound] = useState(false);
  const [error, setError] = useState(null);
  const clearTimer = useRef(null);
  const event = events?.find((e) => e._id === chosen) || null;

  useEffect(() => {
    const read = () => setUser(getSession()?.user || null);
    read();
    try { setSound(localStorage.getItem(SOUND_KEY) === "on"); } catch {}
    return onSessionChange(read);
  }, []);

  // Sound needs a touch first; any tap after a reload is enough.
  useEffect(() => {
    if (!sound) return;
    document.addEventListener("pointerdown", enableSound, { once: true });
    return () => document.removeEventListener("pointerdown", enableSound);
  }, [sound]);

  // The events this person works on that are still to come, and which to start on.
  useEffect(() => {
    if (!user || user.role === "agent" || !may(user, "scan")) return;
    api.get("/events/assigned")
      .then((list) => {
        const open = list.filter((e) => !isOver(e)).sort((a, b) => new Date(a.date) - new Date(b.date));
        setEvents(open);
        const main = open.filter(soon);
        let saved = null;
        try { saved = localStorage.getItem(remember(user)); } catch {}
        const pick = open.find((e) => e._id === saved) || (main.length === 1 ? main[0] : !main.length && open.length === 1 ? open[0] : null);
        setChosen(pick?._id || null);
      })
      .catch((err) => setError(`${err.message || err}`));
  }, [user]);

  const loadCount = () => {
    if (chosen) api.get(`/tickets/count?event=${chosen}`).then(setCount).catch(() => {});
  };
  useEffect(() => {
    setCount(null);
    setLog([]);
    setChoice(null);
    loadCount();
    const timer = setInterval(loadCount, COUNT_EVERY_MS);
    return () => clearInterval(timer);
  }, [chosen]);

  function choose(picked) {
    try { localStorage.setItem(remember(user), picked._id); } catch {}
    setResult(null);
    setChosen(picked._id);
  }

  function change() {
    clearTimeout(clearTimer.current);
    setResult(null);
    setChosen(null);
  }

  function toggleSound(on) {
    setSound(on);
    try { localStorage.setItem(SOUND_KEY, on ? "on" : "off"); } catch {}
    if (on) {
      enableSound();
      beep("ok");
    }
  }

  function show(r) {
    setResult(r);
    setLog((l) => [{ ...r, at: new Date() }, ...l].slice(0, 20));
    if (navigator.vibrate) navigator.vibrate(r.kind === "ok" ? 80 : [60, 60, 60]);
    if (sound) beep(LOOKS[r.kind].tone);
    clearTimeout(clearTimer.current);
    clearTimer.current = setTimeout(() => setResult(null), r.kind === "ok" ? 3000 : 5000);
  }

  async function admit(code) {
    if (busy || choice || !chosen) return;
    setBusy(true);
    clearTimeout(clearTimer.current);
    if (looksLikeBadge(code)) {
      try {
        const res = await api.post(`/badges/scan?event=${chosen}`, { code });
        show({ kind: "ok", title: res.badge.fullName, logTitle: t("Staff · {name}", { name: res.badge.fullName }), badge: res.badge, detail: `${res.badge.staffId}${res.badge.organisation ? ` · ${orgName(res.badge.organisation, t)}` : ""}` });
      } catch (err) {
        show(badgeRefusal(t, err));
      } finally {
        setBusy(false);
      }
      return;
    }
    try {
      // Asking first: a ticket for one person is admitted at once, as ever; one for several comes back for a number.
      const res = await api.post(`/tickets/scan/${encodeURIComponent(code)}?event=${chosen}`, { ask: true });
      if (res.choose) {
        setChoice({ code, entry: res.entry, ticket: res.ticket });
        return;
      }
      setCount((c) => (c ? { ...c, admitted: c.admitted + 1, ...(c.seats !== undefined && { entered: c.entered + 1 }) } : c));
      show({ kind: "ok", title: t("Admit ticket {code}", { code: <span className="whitespace-nowrap">{ticketRef(res.ticket)}</span> }), detail: `${res.ticket.ticketPackage?.title || ""} · ${res.event?.title || ""}` });
    } catch (err) {
      show(refusal(t, err));
    } finally {
      setBusy(false);
    }
  }

  /** Lets the number chosen in, on the ticket that was scanned. */
  async function admitGroup(people) {
    setBusy(true);
    try {
      const res = await api.post(`/tickets/scan/${encodeURIComponent(choice.code)}?event=${chosen}`, { people });
      setChoice(null);
      setCount((c) => (c && c.seats !== undefined ? { ...c, entered: c.entered + people, admitted: c.admitted + (res.entry.remaining === 0 ? 1 : 0) } : c));
      loadCount();
      const { admits, entered, remaining } = res.entry;
      const where = [ticketRef(res.ticket), res.ticket.ticketPackage?.title].filter(Boolean).join(" · ");
      show({
        kind: "ok",
        title: t.n(people, "{count} person admitted", "{count} people admitted"),
        detail: `${where} · ${remaining ? t("{entered} of {admits} in, {left} left", { entered, admits, left: remaining }) : t("{admits} of {admits} in: ticket used up", { admits })}`,
      });
    } catch (err) {
      setChoice(null);
      show(refusal(t, err));
    } finally {
      setBusy(false);
    }
  }

  function submitManual(e) {
    e.preventDefault();
    if (!manual.trim()) return;
    admit(manual.trim());
    setManual("");
  }

  if (user === undefined) return null;
  if (!user) {
    return (
      <AuthShell>
        <p className="text-sm text-ink-soft">{t("Gate staff: log in to start scanning.")}</p>
        <Admin dashboard={false} onLogin={(u) => setUser(u)} />
      </AuthShell>
    );
  }
  if ((user.role === "platform" || user.role === "member") && !may(user, "scan")) return <NoAccess user={user} />;
  if (user.role === "agent") {
    return (
      <Message title={t("Agents confirm payments")} text={t("Scanning tickets is for gate staff, organisers and admins.")}>
        <Link href="/agent" className="btn-primary">{t("Merchant payments")}</Link>
      </Message>
    );
  }

  const look = result && LOOKS[result.kind];
  return (
    <main className="page py-6 max-w-xl mx-auto space-y-4">
      <div className="flex items-baseline justify-between">
        <h1 className="font-display font-medium text-2xl">{t("Scan tickets")}</h1>
        <span className="text-xs text-ink-soft truncate pl-3">{user.email}</span>
      </div>

      {error && <div role="alert" className="notice-bad">{error}</div>}
      {!events && !error && <Loader />}

      {events && events.length === 0 && (
        <div className="notice-warn">
          {user.role === "staff" ? t("You are not assigned to any upcoming event. Ask your organiser or the admin to add you.") : t("You have no upcoming events to scan for.")}
        </div>
      )}

      {events && events.length > 0 && !event && <Choose events={events} onChoose={choose} />}

      {event && (
        <>
          <section aria-label={t("Event being scanned")} className="card p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs text-ink-soft">{t("Scanning for")}</div>
                <h2 className="font-display font-medium text-lg break-words">{event.title}</h2>
                <div className="text-sm text-ink-soft">{t.date(event.date, "ddd D MMM, HH:mm")}{event.location ? ` · ${event.location}` : ""}</div>
              </div>
              {events.length > 1 && <button type="button" className="btn-ghost btn-sm shrink-0" onClick={change}>{t("Change")}</button>}
            </div>
            <Counter count={count} />
            <label className="flex items-center gap-2 text-sm text-ink-soft cursor-pointer w-fit">
              <input type="checkbox" className="accent-brand" checked={sound} onChange={(e) => toggleSound(e.target.checked)} />
              {t("Play a sound for each scan")}
            </label>
          </section>

          <QrScanner onCode={admit} paused={Boolean(result) || Boolean(choice)}>
            {choice && (
              <div className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto bg-night/85 p-3">
                <div className="card w-full max-w-xs space-y-3 p-4">
                  <div className="text-xs text-ink-soft">{t("Ticket {code}", { code: ticketRef(choice.ticket) })}{choice.ticket.ticketPackage?.title ? ` · ${choice.ticket.ticketPackage.title}` : ""}</div>
                  <AdmitPeople entry={choice.entry} busy={busy} onAdmit={admitGroup} onCancel={() => setChoice(null)} />
                </div>
              </div>
            )}
            {result && (
              <div
                role="status"
                className={`absolute inset-0 flex flex-col items-center justify-center text-center p-6 cursor-pointer ${look.panel}`}
                onClick={() => setResult(null)}
              >
                {result.badge ? (
                  <AuthImage
                    path={result.badge.hasPhoto ? `/badges/${result.badge._id}/photo` : null}
                    alt=""
                    className="size-24 rounded-full object-cover ring-4 ring-white/80"
                    fallback={<look.Icon aria-hidden="true" className="w-20 h-20" />}
                  />
                ) : (
                  <look.Icon aria-hidden="true" className="w-20 h-20" />
                )}
                {result.badge && result.kind === "ok" && <div className={`mt-2 text-xs font-semibold tracking-widest ${look.muted}`}>{t("STAFF")}</div>}
                <div className="font-display font-semibold text-3xl mt-2">{result.title}</div>
                {result.badge && result.kind !== "ok" && <div className="mt-1 text-xl font-semibold">{result.badge.fullName}</div>}
                {result.badge && (
                  <>
                    <span className="mt-2 inline-block rounded-full px-3 py-0.5 text-sm font-semibold ring-2 ring-white/70" style={{ background: result.badge.color, color: result.badge.ink }}>{t(result.badge.roleLabel)}</span>
                    {result.kind === "ok" && <div className={`text-sm mt-2 ${look.muted}`}>{t("Access: {zones}", { zones: zonesShown(result.badge.zones, t) || t("none") })}</div>}
                  </>
                )}
                <div className={`text-sm mt-1 ${look.muted}`}>{result.detail}</div>
                <div className={`text-xs mt-4 ${look.muted}`}>{t("Tap to scan the next one")}</div>
              </div>
            )}
          </QrScanner>

          <form onSubmit={submitManual} className="flex gap-2">
            <input
              aria-label={t("Ticket code")}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="input"
              placeholder={t("Or type the ticket code or staff ID")}
              value={manual}
              onChange={(e) => setManual(e.target.value)}
            />
            <button type="submit" className="btn-secondary" disabled={busy || Boolean(choice)}>{t("Admit")}</button>
          </form>

          {log.length > 0 && (
            <div className="card divide-y divide-mist">
              {log.map((entry, i) => (
                <div key={i} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                  <span className={`shrink-0 font-medium ${LOOKS[entry.kind].text}`}>{entry.logTitle || entry.title}</span>
                  <span className="text-ink-soft truncate">{entry.detail}</span>
                  <span className="text-xs text-ink-soft tabular-nums shrink-0">{t.date(entry.at, "HH:mm:ss")}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}
