"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { msg } from "../lib/i18n/core";
import { useT } from "../lib/i18n/client";
import useUser from "../hooks/useUser";
import { may } from "../lib/rights";

/** The sections of one event. Staff badges are a page of their own; the rest are views of the dashboard. */
export const EVENT_TABS = [
  ["overview", msg("Overview")],
  ["packages", msg("Packages")],
  ["attendees", msg("Attendees")],
  ["complimentary", msg("Complimentary")],
  ["messages", msg("Messages")],
  ["staff", msg("Gate staff")],
  ["badges", msg("Staff badges")],
];

/** What a platform user needs for each section. */
export const TAB_RIGHT = { overview: "events.view", packages: "events.view", attendees: "attendees.view", complimentary: "complimentary", messages: "messages", staff: "team.view", badges: "events.manage" };

/** `base` is the event's dashboard address, `current` the id of the section on screen. */
export default function EventTabs({ base, current }) {
  const t = useT();
  const user = useUser();
  const hrefOf = (id) => (id === "badges" ? `${base}/badges` : id === "overview" ? base : `${base}?tab=${id}`);
  // On a phone the row scrolls sideways, so bring the section on screen into view (without moving the page).
  const nav = useRef(null);
  useEffect(() => {
    const row = nav.current;
    const tab = row?.querySelector('[aria-current="page"]');
    if (!tab) return;
    const rowBox = row.getBoundingClientRect();
    const tabBox = tab.getBoundingClientRect();
    row.scrollLeft += tabBox.left - rowBox.left - (rowBox.width - tabBox.width) / 2;
  }, [current]);
  return (
    <nav ref={nav} aria-label={t("Event sections")} className="tabs">
      {EVENT_TABS.filter(([id]) => may(user, TAB_RIGHT[id])).map(([id, label]) => (
        <Link key={id} href={hrefOf(id)} scroll={false} className="tab" aria-current={id === current ? "page" : undefined}>
          {t(label)}
        </Link>
      ))}
    </nav>
  );
}
