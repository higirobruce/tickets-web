import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";

dayjs.extend(utc);
dayjs.extend(timezone);

/**
 * Events are read and entered in one time zone, so a time shows the same whether the web server,
 * a buyer's phone or an organiser abroad renders it. The backend uses the same default.
 */
export const EVENT_TIMEZONE = process.env.NEXT_PUBLIC_EVENT_TIMEZONE || "Africa/Bujumbura";

export const eventTime = (value) => dayjs(value).tz(EVENT_TIMEZONE);

/** "Sun 25 Oct 2026, 17:00" */
export const formatDateTime = (value) => eventTime(value).format("ddd D MMM YYYY, HH:mm");

/** "Wed 2 Dec 2026, 16:00 to 23:00", with the day repeated when it ends on another one. */
export function formatRange(start, end) {
  const sameDay = eventTime(start).isSame(eventTime(end), "day");
  return `${formatDateTime(start)} to ${sameDay ? eventTime(end).format("HH:mm") : formatDateTime(end)}`;
}

/** The value a datetime-local field shows for a stored date. */
export const toDateInput = (value) => eventTime(value).format("YYYY-MM-DDTHH:mm");

/** The stored date for what was typed into a datetime-local field. */
export const fromDateInput = (value) => dayjs.tz(value, EVENT_TIMEZONE).toISOString();
