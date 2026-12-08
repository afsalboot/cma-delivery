// Report insights: pure functions over orders and payment entries (no I/O),
// shared rules from dues.js / ist.js, unit-tested in insights.test.mjs.
// Every day, hour and month is an India (IST) calendar value.

import { orderDue } from "./dues.js";
import { IST_OFFSET_MS, addDaysToKey, istDateKey, istMonthKey } from "./ist.js";

const num = (value) => Number(value || 0);
const round2 = (value) => Math.round(value * 100) / 100;
const istParts = (value) => {
  const shifted = new Date(new Date(value).getTime() + IST_OFFSET_MS);
  return { hour: shifted.getUTCHours(), weekday: shifted.getUTCDay(), day: shifted.getUTCDate() };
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

/**
 * This month so far vs the same days of last month (1st to today's date),
 * so a half-finished month is compared fairly.
 */
export const monthComparison = (orders, now = new Date()) => {
  const thisMonth = istMonthKey(now);
  const lastMonth = addMonthsToKey(thisMonth, -1);
  const today = istParts(now).day;

  const current = orders.filter((order) => istMonthKey(order.createdAt) === thisMonth);
  const previous = orders.filter(
    (order) => istMonthKey(order.createdAt) === lastMonth && istParts(order.createdAt).day <= today,
  );

  return { month: thisMonth, previousMonth: lastMonth, throughDay: today, current: summarise(current), previous: summarise(previous) };
};

/** Orders and billed per day for the last `days` IST days (today included, zeros kept). */
export const ordersPerDay = (orders, now = new Date(), days = 30) => {
  const today = istDateKey(now);
  const first = addDaysToKey(today, -(days - 1));
  const map = new Map(Array.from({ length: days }, (_, index) => [addDaysToKey(first, index), { date: addDaysToKey(first, index), orders: 0, billed: 0 }]));

  for (const order of orders) {
    const row = map.get(istDateKey(order.createdAt));
    if (row) {
      row.orders += 1;
      row.billed += num(order.totalAmount);
    }
  }

  return [...map.values()].map((row) => ({ ...row, billed: round2(row.billed) }));
};

/** Orders per weekday over the last `days` days (today included). */
export const weekdayPattern = (orders, now = new Date(), days = 182) => {
  const today = istDateKey(now);
  const first = addDaysToKey(today, -(days - 1));
  const counts = WEEKDAYS.map((day) => ({ day, orders: 0, billed: 0 }));

  for (const order of orders) {
    const key = istDateKey(order.createdAt);
    if (key >= first && key <= today) {
      const row = counts[istParts(order.createdAt).weekday];
      row.orders += 1;
      row.billed += num(order.totalAmount);
    }
  }

  return counts.map((row) => ({ ...row, billed: round2(row.billed) }));
};

/** Orders by IST hour over the last `days` days (about 6 months by default); only the hours between the first and last busy hour. */
export const hourPattern = (orders, now = new Date(), days = 182) => {
  const today = istDateKey(now);
  const first = addDaysToKey(today, -(days - 1));
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, orders: 0 }));

  for (const order of orders) {
    const key = istDateKey(order.createdAt);
    if (key >= first && key <= today) {
      hours[istParts(order.createdAt).hour].orders += 1;
    }
  }

  const busy = hours.filter((row) => row.orders > 0);
  if (busy.length === 0) {
    return [];
  }

  return hours.slice(busy[0].hour, busy.at(-1).hour + 1);
};

/** Cash vs GPay received per month (payment entries), last `months` months incl. this one. */
export const paymentsByMonth = (payments, now = new Date(), months = 6) => {
  const thisMonth = istMonthKey(now);
  const rows = Array.from({ length: months }, (_, index) => ({ month: addMonthsToKey(thisMonth, index - (months - 1)), cash: 0, gpay: 0 }));
  const byMonth = new Map(rows.map((row) => [row.month, row]));

  for (const payment of payments) {
    const row = byMonth.get(istMonthKey(payment.createdAt));
    if (!row) continue;
    if (payment.method === "CASH") row.cash += num(payment.amount);
    else if (payment.method === "GPAY") row.gpay += num(payment.amount);
  }

  return rows.map((row) => ({ ...row, cash: round2(row.cash), gpay: round2(row.gpay) }));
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

/** Biggest customers and places this IST month, by amount billed. */
export const topThisMonth = (orders, now = new Date(), limit = 5) => {
  const thisMonth = istMonthKey(now);
  const current = orders.filter((order) => istMonthKey(order.createdAt) === thisMonth);

  return {
    customers: topBy(current, (order) => String(customerOf(order)?._id || order.customer || ""), (order) => customerOf(order)?.name || "Unknown customer", limit),
    places: topBy(current, (order) => placeKey(order.place || customerOf(order)?.place), (order) => String(order.place || customerOf(order)?.place || "").trim(), limit),
  };
};

/** Everything the Insights section shows, in one object. */
export const buildInsights = ({ orders = [], openOrders = [], payments = [], now = new Date() }) => ({
  dateKey: istDateKey(now),
  comparison: monthComparison(orders, now),
  perDay: ordersPerDay(orders, now),
  weekdays: weekdayPattern(orders, now),
  hours: hourPattern(orders, now),
  payments: paymentsByMonth(payments, now),
  ageing: duesAgeing(openOrders, now),
  top: topThisMonth(orders, now),
});
