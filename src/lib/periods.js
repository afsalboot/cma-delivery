// Report periods: presets and custom ranges as inclusive IST date keys
// ("2026-12-01" .. "2026-12-09"), plus the trend chart for a range.
// Pure functions, shared by the API and the Reports screen; tested in
// periods.test.mjs.

import { orderDue } from "./dues.js";
import { addDaysToKey, istDateKey, istDaysBetween, istMonthKey } from "./ist.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Longest custom range (about 3 years) so one request stays small. */
export const MAX_RANGE_DAYS = 1100;

export const PRESETS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "week", label: "This week" },
  { value: "last7", label: "Last 7 days" },
  { value: "month", label: "This month" },
  { value: "lastMonth", label: "Last month" },
  { value: "last30", label: "Last 30 days" },
  { value: "year", label: "This year" },
  { value: "custom", label: "Custom" },
];

const monthStart = (monthKey) => `${monthKey}-01`;
export const monthEnd = (monthKey) => {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
};
const shiftMonth = (monthKey, months) => {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 7);
};

/** { from, to } for a preset (weeks start on Monday). */
export const presetRange = (preset, now = new Date()) => {
  const today = istDateKey(now);
  const month = istMonthKey(now);

  switch (preset) {
    case "yesterday": {
      const day = addDaysToKey(today, -1);
      return { from: day, to: day };
    }
    case "week": {
      const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Mon = 0
      return { from: addDaysToKey(today, -weekday), to: today };
    }
    case "last7":
      return { from: addDaysToKey(today, -6), to: today };
    case "month":
      return { from: monthStart(month), to: today };
    case "lastMonth": {
      const last = shiftMonth(month, -1);
      return { from: monthStart(last), to: monthEnd(last) };
    }
    case "last30":
      return { from: addDaysToKey(today, -29), to: today };
    case "year":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case "today":
    default:
      return { from: today, to: today };
  }
};

/** "9 Dec", "9 Dec 2025" when not this year. */
export const formatKey = (key, now = new Date()) => {
  const [year, month, day] = key.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]}${String(year) === istDateKey(now).slice(0, 4) ? "" : ` ${year}`}`;
};

/** "9 Dec" or "1 Dec – 9 Dec". */
export const rangeLabel = ({ from, to }, now = new Date()) =>
  from === to ? formatKey(from, now) : `${formatKey(from, now)} – ${formatKey(to, now)}`;

/**
 * Checks a requested range. Returns { from, to, days } or throws with a
 * message the screen can show. `to` may not be in the future.
 */
export const validateRange = ({ from, to }, now = new Date()) => {
  if (!KEY.test(String(from || "")) || !KEY.test(String(to || ""))) {
    throw new Error("Pick a start and end date");
  }

  if (from > to) {
    throw new Error("Start date must be on or before the end date");
  }

  const today = istDateKey(now);

  if (from > today) {
    throw new Error("Start date can't be in the future");
  }

  const end = to > today ? today : to;
  const days = istDaysBetween(from, end) + 1;

  if (days > MAX_RANGE_DAYS) {
    throw new Error("Pick a range of up to 3 years");
  }

  return { from, to: end, days };
};

/**
 * Trend chart for a range.
 * - Under 7 days: the 12 days ending on `to` (a single day alone says little).
 * - Up to 62 days: one bar per day in the range.
 * - Longer: one bar per month.
 * Empty days/months are kept as zero.
 */
export const rangeChart = ({ orders = [], collectedOf = () => 0, from, to, now = new Date() }) => {
  const days = istDaysBetween(from, to) + 1;
  const monthly = days > 62;
  const start = days < 7 ? addDaysToKey(to, -11) : from;
  const buckets = new Map();

  if (monthly) {
    for (let month = from.slice(0, 7); month <= to.slice(0, 7); month = shiftMonth(month, 1)) {
      buckets.set(month, { key: month, label: `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(2, 4)}`, revenue: 0, collected: 0, credit: 0 });
    }
  } else {
    for (let day = start; day <= to; day = addDaysToKey(day, 1)) {
      buckets.set(day, { key: day, label: formatKey(day, now), revenue: 0, collected: 0, credit: 0 });
    }
  }

  for (const order of orders) {
    const dayKey = istDateKey(order.createdAt);
    const bucket = buckets.get(monthly ? dayKey.slice(0, 7) : dayKey);

    if (!bucket) continue;
    bucket.revenue += Number(order.totalAmount || 0);
    bucket.collected += collectedOf(order);
    bucket.credit += orderDue(order);
  }

  const round2 = (value) => Math.round(value * 100) / 100;

  return {
    granularity: monthly ? "month" : "day",
    title: monthly ? "By month" : days < 7 ? `12 days to ${formatKey(to, now)}` : "By day",
    points: [...buckets.values()].map((point) => ({
      ...point,
      revenue: round2(point.revenue),
      collected: round2(point.collected),
      credit: round2(point.credit),
    })),
  };
};
