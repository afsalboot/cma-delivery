// India Standard Time date helpers. The shop runs on IST (UTC+5:30, no DST);
// the server (Vercel) runs on UTC, so every "today" / "this month" / day key
// must be worked out here instead of with the machine's local time.

export const IST_OFFSET_MS = 330 * 60 * 1000;

const shift = (value) => new Date(new Date(value).getTime() + IST_OFFSET_MS);

/** "2026-12-09": the IST calendar day of a time. */
export const istDateKey = (value = new Date()) => shift(value).toISOString().slice(0, 10);

/** "2026-12": the IST month of a time. */
export const istMonthKey = (value = new Date()) => istDateKey(value).slice(0, 7);

/** UTC instant at which an IST day ("2026-12-09") starts. */
export const istDayStart = (key) => new Date(new Date(`${key}T00:00:00Z`).getTime() - IST_OFFSET_MS);

/** Start of today in IST, as a Date. */
export const istStartOfToday = (now = new Date()) => istDayStart(istDateKey(now));

/** Start of this IST month, as a Date. */
export const istStartOfMonth = (now = new Date()) => istDayStart(`${istMonthKey(now)}-01`);

/** Add whole days to a date key. */
export const addDaysToKey = (key, days) => {
  const date = new Date(`${key}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/** Whole IST days from `from` to `to` (both times or date keys). */
export const istDaysBetween = (from, to = new Date()) => {
  const key = (value) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : istDateKey(value));
  return Math.round((new Date(`${key(to)}T00:00:00Z`) - new Date(`${key(from)}T00:00:00Z`)) / 86400000);
};
