// Report insights: pure functions over orders and payment entries (no I/O),
// shared rules from dues.js / ist.js, unit-tested in insights.test.mjs.
// Every day, hour and month is an India (IST) calendar value.

import { orderDue } from "./dues.js";
import { IST_OFFSET_MS, addDaysToKey, istDateKey, istDaysBetween, istMonthKey } from "./ist.js";
import { formatKey, monthEnd, rangeLabel, validateRange } from "./periods.js";

const num = (value) => Number(value || 0);
const round2 = (value) => Math.round(value * 100) / 100;
const istParts = (value) => {
  const shifted = new Date(new Date(value).getTime() + IST_OFFSET_MS);
  return { hour: shifted.getUTCHours(), weekday: shifted.getUTCDay() };
};

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "2026-12" → "2026-11" (offset in months). */
export const addMonthsToKey = (monthKey, months) => {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + months, 1));
  return date.toISOString().slice(0, 7);
};

const kgOf = (order) => (order.items || []).reduce((sum, item) => sum + num(item.kg) * Math.max(1, num(item.quantity) || 1), 0);

const summarise = (orders) => {
  const billed = orders.reduce((sum, order) => sum + num(order.totalAmount), 0);
  const kg = orders.reduce((sum, order) => sum + kgOf(order), 0);
  const rated = orders.flatMap((order) => (order.items || []).filter((item) => num(item.kg) > 0 && num(item.pricePerKg) > 0));
  const ratedKg = rated.reduce((sum, item) => sum + num(item.kg) * Math.max(1, num(item.quantity) || 1), 0);
  const ratedValue = rated.reduce((sum, item) => sum + num(item.kg) * Math.max(1, num(item.quantity) || 1) * num(item.pricePerKg), 0);

  return {
    orders: orders.length,
    billed: round2(billed),
    avgOrder: orders.length ? round2(billed / orders.length) : 0,
    kg: round2(kg),
    // Weighted by kg, from orders entered as "chicken by kg".
    avgRate: ratedKg > 0 ? round2(ratedValue / ratedKg) : 0,
  };
};

const inRange = (value, { from, to }) => {
  const key = istDateKey(value);
  return key >= from && key <= to;
};

const monthName = (monthKey) => formatKey(`${monthKey}-01`).split(" ")[1];
const earlier = (a, b) => (a < b ? a : b);

/**
 * The period "More insights" shows, from what was picked:
 *   { mode: "month", month: "2026-12" }, { mode: "year", year: "2026" } or
 *   { mode: "custom", from, to }. No month/year = the current one.
 * All ranges are inclusive IST date keys:
 * - from/to: the period itself, never past today.
 * - previous: what it is compared with. The month or year before (the same
 *   dates only, while the period is unfinished), or as many days just before
 *   a custom range.
 * - pattern: range for busiest days/hours and cash vs GPay. One month says
 *   little there, so month mode uses the last 6 months.
 * Throws with a message the screen can show.
 */
export const insightPeriod = ({ mode = "month", month, year, from, to } = {}, now = new Date()) => {
  const today = istDateKey(now);

  if (mode === "custom") {
    const range = validateRange({ from, to }, now);
    const { days } = range;
    const picked = { from: range.from, to: range.to };

    return {
      mode,
      ...picked,
      previous: { from: addDaysToKey(range.from, -days), to: addDaysToKey(range.from, -1) },
      pattern: picked,
      label: rangeLabel(picked, now),
      previousName: "Before",
      title: days === 1 ? "Compared with the day before" : "Compared with the days before",
      subtitle: `${rangeLabel(picked, now)} vs ${days === 1 ? "1 day" : `${days} days`} before`,
    };
  }

  if (mode === "year") {
    const key = String(year || today.slice(0, 4));
    if (!/^\d{4}$/.test(key)) throw new Error("Pick a year for the date range");
    if (key > today.slice(0, 4)) throw new Error("The date range can't be in the future");

    const last = String(Number(key) - 1);
    const end = earlier(`${key}-12-31`, today);
    const whole = end.endsWith("-12-31");
    const picked = { from: `${key}-01-01`, to: end };
    // 29 Feb has no match in the year before: stop at its last day of February.
    const sameDay = earlier(`${last}${end.slice(4)}`, monthEnd(`${last}${end.slice(4, 7)}`));

    return {
      mode,
      ...picked,
      previous: { from: `${last}-01-01`, to: sameDay },
      pattern: picked,
      label: key,
      previousName: last,
      title: key === today.slice(0, 4) ? "This year vs last year" : "Compared with the year before",
      subtitle: whole ? `${key} vs ${last}` : `1 Jan – ${formatKey(end, now)} vs same dates in ${last}`,
    };
  }

  if (mode !== "month") throw new Error("Unknown date range");

  const current = istMonthKey(now);
  const key = String(month || current);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key)) throw new Error("Pick a month for the date range");
  if (key > current) throw new Error("The date range can't be in the future");

  const last = addMonthsToKey(key, -1);
  const end = earlier(monthEnd(key), today);
  const whole = end === monthEnd(key);
  const day = Number(end.slice(8));
  const previousTo = whole ? monthEnd(last) : earlier(`${last}${end.slice(7)}`, monthEnd(last));
  const label = `${monthName(key)} ${key.slice(0, 4)}`;
  const span = (lastDay, name) => (lastDay === 1 ? `1 ${name}` : `1–${lastDay} ${name}`);

  return {
    mode,
    from: `${key}-01`,
    to: end,
    previous: { from: `${last}-01`, to: previousTo },
    pattern: { from: `${addMonthsToKey(current, -5)}-01`, to: today },
    label,
    previousName: monthName(last),
    title: key === current ? "This month vs last month" : "Compared with the month before",
    subtitle: whole
      ? `${label} vs ${monthName(last)} ${last.slice(0, 4)}`
      : `${span(day, monthName(key))} vs ${span(Number(previousTo.slice(8)), monthName(last))}`,
  };
};

/** Totals of the period and of the one it is compared with. */
export const comparePeriods = (orders, { from, to, previous }) => ({
  current: summarise(orders.filter((order) => inRange(order.createdAt, { from, to }))),
  previous: summarise(orders.filter((order) => inRange(order.createdAt, previous))),
});

/**
 * Orders and billed over a range, zeros kept: one row per day up to 62 days,
 * one per month beyond that. `key` is a date key or a month key.
 */
export const ordersTrend = (orders, { from, to }) => {
  const monthly = istDaysBetween(from, to) + 1 > 62;
  const map = new Map();

  if (monthly) {
    for (let key = from.slice(0, 7); key <= to.slice(0, 7); key = addMonthsToKey(key, 1)) map.set(key, { key, orders: 0, billed: 0 });
  } else {
    for (let key = from; key <= to; key = addDaysToKey(key, 1)) map.set(key, { key, orders: 0, billed: 0 });
  }

  for (const order of orders) {
    if (!inRange(order.createdAt, { from, to })) continue;
    const row = map.get(monthly ? istMonthKey(order.createdAt) : istDateKey(order.createdAt));
    row.orders += 1;
    row.billed += num(order.totalAmount);
  }

  return { monthly, rows: [...map.values()].map((row) => ({ ...row, billed: round2(row.billed) })) };
};

/** Orders per weekday in a range. */
export const weekdayPattern = (orders, range) => {
  const counts = WEEKDAYS.map((day) => ({ day, orders: 0, billed: 0 }));

  for (const order of orders) {
    if (!inRange(order.createdAt, range)) continue;
    const row = counts[istParts(order.createdAt).weekday];
    row.orders += 1;
    row.billed += num(order.totalAmount);
  }

  return counts.map((row) => ({ ...row, billed: round2(row.billed) }));
};

/** Orders by IST hour in a range; only the hours between the first and last busy hour. */
export const hourPattern = (orders, range) => {
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, orders: 0 }));

  for (const order of orders) {
    if (inRange(order.createdAt, range)) hours[istParts(order.createdAt).hour].orders += 1;
  }

  const busy = hours.filter((row) => row.orders > 0);
  if (busy.length === 0) {
    return [];
  }

  return hours.slice(busy[0].hour, busy.at(-1).hour + 1);
};

/** Cash vs GPay received (payment entries) in a range, per month. */
export const paymentsByMonth = (payments, { from, to }) => {
  const byMonth = new Map();
  for (let month = from.slice(0, 7); month <= to.slice(0, 7); month = addMonthsToKey(month, 1)) {
    byMonth.set(month, { month, cash: 0, gpay: 0 });
  }

  for (const payment of payments) {
    if (!inRange(payment.createdAt, { from, to })) continue;
    const row = byMonth.get(istMonthKey(payment.createdAt));
    if (payment.method === "CASH") row.cash += num(payment.amount);
    else if (payment.method === "GPAY") row.gpay += num(payment.amount);
  }

  return [...byMonth.values()].map((row) => ({ ...row, cash: round2(row.cash), gpay: round2(row.gpay) }));
};

export const AGE_BUCKETS = [
  { key: "0-7", label: "Up to 7 days", max: 7 },
  { key: "8-15", label: "8–15 days", max: 15 },
  { key: "16-30", label: "16–30 days", max: 30 },
  { key: "30+", label: "Over 30 days", max: Infinity },
];

/** Money still owed on open orders, by how old the order is (IST days). */
export const duesAgeing = (orders, now = new Date()) => {
  const today = new Date(`${istDateKey(now)}T00:00:00Z`).getTime();
  const buckets = AGE_BUCKETS.map(({ key, label }) => ({ key, label, amount: 0, orders: 0 }));

  for (const order of orders) {
    const due = orderDue(order);
    if (due <= 0) continue;
    const when = order.deliveryDate || order.createdAt;
    const age = Math.round((today - new Date(`${istDateKey(when)}T00:00:00Z`).getTime()) / 86400000);
    const index = AGE_BUCKETS.findIndex((bucket) => age <= bucket.max);
    buckets[index].amount += due;
    buckets[index].orders += 1;
  }

  return buckets.map((bucket) => ({ ...bucket, amount: round2(bucket.amount) }));
};

const topBy = (orders, keyOf, labelOf, limit) => {
  const map = new Map();

  for (const order of orders) {
    const key = keyOf(order);
    if (!key) continue;
    if (!map.has(key)) map.set(key, { key, name: labelOf(order), orders: 0, billed: 0 });
    const row = map.get(key);
    row.orders += 1;
    row.billed += num(order.totalAmount);
  }

  return [...map.values()]
    .map((row) => ({ ...row, billed: round2(row.billed) }))
    .sort((a, b) => b.billed - a.billed || b.orders - a.orders)
    .slice(0, limit);
};

const customerOf = (order) => (order.customer && typeof order.customer === "object" ? order.customer : null);
const placeKey = (place) => String(place || "").toLowerCase().replace(/\s+/g, " ").trim();

/** Biggest customers and places in a range, by amount billed. */
export const topInRange = (orders, range, limit = 5) => {
  const current = orders.filter((order) => inRange(order.createdAt, range));

  return {
    customers: topBy(current, (order) => String(customerOf(order)?._id || order.customer || ""), (order) => customerOf(order)?.name || "Unknown customer", limit),
    places: topBy(current, (order) => placeKey(order.place || customerOf(order)?.place), (order) => String(order.place || customerOf(order)?.place || "").trim(), limit),
  };
};

/** Everything the Insights section shows, in one object. `period` is from insightPeriod. */
export const buildInsights = ({ orders = [], openOrders = [], payments = [], period, now = new Date() }) => ({
  period,
  comparison: comparePeriods(orders, period),
  trend: ordersTrend(orders, period),
  weekdays: weekdayPattern(orders, period.pattern),
  hours: hourPattern(orders, period.pattern),
  payments: paymentsByMonth(payments, period.pattern),
  ageing: duesAgeing(openOrders, now),
  top: topInRange(orders, period),
});
