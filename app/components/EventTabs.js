"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";

/** The sections of one event. Staff badges are a page of their own; the rest are views of the dashboard. */
export const EVENT_TABS = [
  ["overview", "Overview"],
  ["packages", "Packages"],
  ["attendees", "Attendees"],
  ["complimentary", "Complimentary"],
  ["messages", "Messages"],
  ["staff", "Gate staff"],
  ["badges", "Staff badges"],
];

/** `base` is the event's dashboard address, `current` the id of the section on screen. */
export default function EventTabs({ base, current }) {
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
    <nav ref={nav} aria-label="Event sections" className="tabs">
      {EVENT_TABS.map(([id, label]) => (
        <Link key={id} href={hrefOf(id)} scroll={false} className="tab" aria-current={id === current ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
