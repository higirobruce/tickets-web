"use client";
import { ChevronRightIcon } from "@heroicons/react/24/outline";
import { isOver } from "@/app/lib/events";
import Avatar from "./Avatar";
import { allLabel, merchantLabel, ROLES } from "./access";

const CODES_SHOWN = 3;
const EVENTS_SHOWN = 2;

/** Columns on a wide screen; below that each person is a block with the same parts labelled. */
const COLUMNS = {
  staff: "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.5fr)_1.5rem]",
  agent: "lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1.05fr)_minmax(0,0.9fr)_minmax(0,1.15fr)_1.5rem]",
};

function Part({ label, children }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 text-xs text-muted lg:sr-only">{label}</div>
      {children}
    </div>
  );
}

function Events({ member, events, isAdmin }) {
  if (member.allEvents) {
    const scope = !member.organiser ? undefined : isAdmin ? member.organiserName : "own";
    return <span className="chip-ok !whitespace-normal">{allLabel(scope).replace("All my events", "All their events")}</span>;
  }
  const mine = events.filter((e) => (member.events || []).includes(e._id)).sort((a, b) => Number(isOver(a)) - Number(isOver(b)));
  if (!mine.length) return <span className="chip-warn !whitespace-normal">No events yet: {ROLES[member.role].cannot}</span>;
  const more = mine.length - EVENTS_SHOWN;
  return (
    <ul className="space-y-0.5">
      {mine.slice(0, EVENTS_SHOWN).map((e) => (
        <li key={e._id} className={`truncate ${isOver(e) ? "text-muted" : ""}`} title={e.title}>{e.title}{isOver(e) ? " (ended)" : ""}</li>
      ))}
      {more > 0 && <li className="text-xs text-muted">and {more} more</li>}
    </ul>
  );
}

function Person({ member, events, desk, isAdmin, onOpen }) {
  const role = isAdmin ? member.role : "staff";
  const name = [member.firstName, member.lastName].filter(Boolean).join(" ") || member.email;
  const place = desk.places.find((p) => p._id === member.pointOfSale);
  const codes = desk.merchants.filter((m) => member.merchants?.includes(m._id));
  return (
    <article aria-label={member.email} className={`relative grid gap-x-5 gap-y-3 px-4 py-4 text-sm hover:bg-head sm:px-5 lg:items-center ${role === "agent" ? "sm:grid-cols-3" : ""} ${COLUMNS[role]}`}>
      <div className={`flex min-w-0 items-center gap-3 pr-7 lg:pr-0 ${role === "agent" ? "sm:col-span-3 lg:col-span-1" : ""}`}>
        <Avatar member={member} />
        <div className="min-w-0">
          {/* The button stretches over the whole row, so any part of it opens the person. */}
          <button type="button" aria-label={`Manage ${name}`} onClick={() => onOpen(member)} className="block max-w-full truncate text-left font-semibold cursor-pointer after:absolute after:inset-0">{name}</button>
          <div className="truncate text-xs text-muted" title={member.email}>{member.email}</div>
          {member.organiserName && <div className="truncate text-xs text-muted">Works for {member.organiserName}</div>}
          {member.status === "deactivated" && <span className="chip-bad mt-1">Deactivated</span>}
        </div>
      </div>
      {role === "agent" && (
        <>
          <Part label="Point of sale">
            {place ? (
              <>
                <div className="truncate font-medium" title={place.name}>{place.name}</div>
                <div className="truncate text-xs text-muted" title={place.address}>{place.address}</div>
              </>
            ) : (
              <span className="chip-warn">No point of sale</span>
            )}
          </Part>
          <Part label="Merchant codes">
            {codes.length ? (
              <div className="flex flex-wrap gap-1.5">
                {codes.slice(0, CODES_SHOWN).map((m) => <span key={m._id} className="chip-muted tabular-nums" title={merchantLabel(m)}>{m.code}</span>)}
                {codes.length > CODES_SHOWN && <span className="text-xs text-muted">+{codes.length - CODES_SHOWN}</span>}
              </div>
            ) : (
              <span className="chip-warn !whitespace-normal">No code: cannot confirm payments</span>
            )}
          </Part>
        </>
      )}
      <Part label="Events">
        <Events member={member} events={events} isAdmin={isAdmin} />
      </Part>
      <ChevronRightIcon aria-hidden="true" className="absolute right-4 top-6 size-5 text-muted lg:static" />
    </article>
  );
}

/** The people of one kind, each opening on a click. */
export default function PeopleList({ role, people, ...rest }) {
  const heads = role === "agent" ? ["Person", "Point of sale", "Merchant codes", "Events"] : ["Person", "Events"];
  return (
    <div className="card overflow-hidden">
      <div aria-hidden="true" className={`hidden gap-x-5 border-b border-hair bg-head px-5 py-3 text-xs font-medium text-muted lg:grid ${COLUMNS[role]}`}>
        {heads.map((h) => <span key={h}>{h}</span>)}
      </div>
      <div className="divide-y divide-hair">
        {people.map((m) => <Person key={m._id} member={m} {...rest} />)}
      </div>
    </div>
  );
}
