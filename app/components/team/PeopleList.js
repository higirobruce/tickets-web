"use client";
import RowList from "@/app/components/RowList";
import { isOver } from "@/app/lib/events";
import Avatar from "./Avatar";
import { allLabel, merchantLabel, ROLES } from "./access";
import { useT } from "@/app/lib/i18n/client";

const CODES_SHOWN = 3;
const EVENTS_SHOWN = 2;

function Events({ member, events, isAdmin }) {
  const t = useT();
  if (member.allEvents) {
    const scope = !member.organiser ? undefined : isAdmin ? member.organiserName : "own";
    // Said about someone else, so "my" becomes "their".
    return <span className="chip-ok !whitespace-normal">{scope === "own" ? t("All their events, including new ones") : allLabel(t, scope)}</span>;
  }
  const mine = events.filter((e) => (member.events || []).includes(e._id)).sort((a, b) => Number(isOver(a)) - Number(isOver(b)));
  if (!mine.length) return <span className="chip-warn !whitespace-normal">{t(ROLES[member.role].none)}</span>;
  const more = mine.length - EVENTS_SHOWN;
  return (
    <ul className="space-y-0.5">
      {mine.slice(0, EVENTS_SHOWN).map((e) => (
        <li key={e._id} className={`truncate ${isOver(e) ? "text-muted" : ""}`} title={e.title}>{e.title}{isOver(e) ? ` ${t("(ended)")}` : ""}</li>
      ))}
      {more > 0 && <li className="text-xs text-muted">{t.n(more, "and {count} more", "and {count} more")}</li>}
    </ul>
  );
}

const nameOf = (member) => [member.firstName, member.lastName].filter(Boolean).join(" ") || member.email;

/** The people of one kind, each opening on a click. */
export default function PeopleList({ role, people, events, desk, isAdmin, onOpen }) {
  const t = useT();
  const agent = role === "agent";
  const placeColumn = {
    head: t("Point of sale"),
    cell: (m) => {
      const place = desk.places.find((p) => p._id === m.pointOfSale);
      return place ? (
        <>
          <div className="truncate font-medium" title={place.name}>{place.name}</div>
          <div className="truncate text-xs text-muted" title={place.address}>{place.address}</div>
        </>
      ) : (
        <span className="chip-warn">{t("No point of sale")}</span>
      );
    },
  };
  const codeColumn = {
    head: t("Merchant codes"),
    cell: (m) => {
      const codes = desk.merchants.filter((x) => m.merchants?.includes(x._id));
      return codes.length ? (
        <div className="flex flex-wrap gap-1.5">
          {codes.slice(0, CODES_SHOWN).map((x) => <span key={x._id} className="chip-muted tabular-nums" title={merchantLabel(x)}>{x.code}</span>)}
          {codes.length > CODES_SHOWN && <span className="text-xs text-muted">+{codes.length - CODES_SHOWN}</span>}
        </div>
      ) : (
        <span className="chip-warn !whitespace-normal">{t("No code: cannot confirm payments")}</span>
      );
    },
  };
  const eventColumn = { head: t("Events"), cell: (m) => <Events member={m} events={events} isAdmin={isAdmin} /> };

  return (
    <RowList
      rows={people}
      nameOf={(m) => m.email}
      openLabel={(m) => t("Manage {name}", { name: nameOf(m) })}
      onOpen={onOpen}
      grid={agent ? "lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1.05fr)_minmax(0,0.9fr)_minmax(0,1.15fr)_1.5rem]" : "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.5fr)_1.5rem]"}
      stack={agent ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1"}
      lead={{
        head: t("Person"),
        media: (m) => <Avatar member={m} />,
        title: nameOf,
        under: (m) => (
          <>
            <div className="truncate text-xs text-muted" title={m.email}>{m.email}</div>
            {agent && m.phoneNumber?.phone && <div className="truncate text-xs text-muted tabular-nums">+{m.phoneNumber.countryCode} {m.phoneNumber.phone}</div>}
            {agent && !m.phoneNumber?.phone && <span className="chip-warn mt-1 mr-1 !whitespace-normal">{t("No phone number")}</span>}
            {m.organiserName && <div className="truncate text-xs text-muted">{t("Works for {name}", { name: m.organiserName })}</div>}
            {agent && isAdmin && !m.organiser && <span className="chip-warn mt-1 mr-1 !whitespace-normal" title={t("Can sell events of any organiser. Give their point of sale or merchant codes to an organiser.")}>{t("Needs an organiser")}</span>}
            {m.status === "deactivated" && <span className="chip-bad mt-1">{t("Deactivated")}</span>}
          </>
        ),
      }}
      columns={agent ? [placeColumn, codeColumn, eventColumn] : [eventColumn]}
    />
  );
}
