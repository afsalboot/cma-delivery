import { test } from "node:test";
import assert from "node:assert/strict";

import { buildInsights, comparePeriods, duesAgeing, hourPattern, insightPeriod, ordersTrend, paymentsByMonth, topInRange, weekdayPattern } from "./insights.js";

// 9 Dec 2026, 12:00 IST.
const NOW = new Date("2026-12-09T06:30:00Z");
const at = (ist) => new Date(new Date(`${ist}Z`).getTime() - 330 * 60000).toISOString();
const order = (ist, over = {}) => ({ _id: Math.random().toString(36), createdAt: at(ist), totalAmount: 100, paidAmount: 100, paymentStatus: "PAID", ...over });

test("month comparison uses the same days of last month", () => {
  const period = insightPeriod({}, NOW);
  const result = comparePeriods(
    [
      order("2026-12-02T10:00:00", { totalAmount: 300, items: [{ kg: 2, pricePerKg: 150 }] }),
      order("2026-12-09T09:00:00", { totalAmount: 100 }),
      order("2026-11-05T10:00:00", { totalAmount: 200 }),
      order("2026-11-20T10:00:00", { totalAmount: 900 }), // after the 9th: not compared
    ],
    period,
  );
  assert.equal(period.subtitle, "1–9 Dec vs 1–9 Nov");
  assert.deepEqual(result.current, { orders: 2, billed: 400, avgOrder: 200, kg: 2, avgRate: 150 });
  assert.equal(result.previous.orders, 1);
  assert.equal(result.previous.billed, 200);
});

test("orders per day keeps empty days and counts by IST date", () => {
  // 00:30 IST on 9 Dec is still 8 Dec in UTC.
  const { rows, monthly } = ordersTrend([order("2026-12-09T00:30:00"), order("2026-12-01T12:00:00")], { from: "2026-11-30", to: "2026-12-09" });
  assert.equal(monthly, false);
  assert.equal(rows.length, 10);
  assert.equal(rows.at(-1).key, "2026-12-09");
  assert.equal(rows.at(-1).orders, 1);
  assert.equal(rows.find((row) => row.key === "2026-12-01").orders, 1);
  assert.equal(rows.find((row) => row.key === "2026-12-05").orders, 0);
});

test("weekday pattern counts orders inside the window", () => {
  // 6 Dec 2026 is a Sunday; 1 Nov is outside the range.
  const rows = weekdayPattern([order("2026-12-06T10:00:00"), order("2026-11-29T10:00:00"), order("2026-11-01T10:00:00")], { from: "2026-11-26", to: "2026-12-09" });
  assert.equal(rows[0].day, "Sun");
  assert.equal(rows[0].orders, 2);
  assert.equal(rows[0].billed, 200);
  assert.equal(rows[1].orders, 0);
});

test("hour pattern trims to the busy hours", () => {
  const rows = hourPattern([order("2026-12-08T09:15:00"), order("2026-12-08T13:40:00"), order("2026-12-07T13:05:00")], { from: "2026-12-01", to: "2026-12-09" });
  assert.deepEqual(rows.map((row) => row.hour), [9, 10, 11, 12, 13]);
  assert.equal(rows.at(-1).orders, 2);
});

test("payments by month split cash and GPay", () => {
  const rows = paymentsByMonth(
    [
      { createdAt: at("2026-12-01T10:00:00"), method: "CASH", amount: 100 },
      { createdAt: at("2026-12-03T10:00:00"), method: "GPAY", amount: 50 },
      { createdAt: at("2026-11-30T23:00:00"), method: "CASH", amount: 70 },
      { createdAt: at("2026-12-03T10:00:00"), method: "MIXED", amount: 999 },
    ],
    { from: "2026-10-01", to: "2026-12-09" },
  );
  assert.deepEqual(rows, [
    { month: "2026-10", cash: 0, gpay: 0 },
    { month: "2026-11", cash: 70, gpay: 0 },
    { month: "2026-12", cash: 100, gpay: 50 },
  ]);
});

test("dues ageing buckets open orders by IST age", () => {
  const open = (ist, total) => order(ist, { paymentStatus: "PENDING", paidAmount: 0, totalAmount: total });
  const rows = duesAgeing([open("2026-12-08T10:00:00", 100), open("2026-11-25T10:00:00", 50), open("2026-10-01T10:00:00", 30), order("2026-10-01T10:00:00")], NOW);
  assert.deepEqual(rows.map((row) => [row.key, row.amount, row.orders]), [["0-7", 100, 1], ["8-15", 50, 1], ["16-30", 0, 0], ["30+", 30, 1]]);
});

test("top customers and places in the range", () => {
  const a = { _id: "a", name: "Afsal" };
  const b = { _id: "b", name: "Binu" };
  const { customers, places } = topInRange(
    [
      order("2026-12-02T10:00:00", { customer: a, place: "Ppm", totalAmount: 300 }),
      order("2026-12-03T10:00:00", { customer: b, place: "ppm ", totalAmount: 100 }),
      order("2026-12-04T10:00:00", { customer: b, place: "Town", totalAmount: 150 }),
      order("2026-11-04T10:00:00", { customer: b, place: "Town", totalAmount: 999 }),
    ],
    { from: "2026-12-01", to: "2026-12-09" },
  );
  assert.deepEqual(customers.map((row) => [row.name, row.billed, row.orders]), [["Afsal", 300, 1], ["Binu", 250, 2]]);
  assert.deepEqual(places.map((row) => [row.name, row.billed]), [["Ppm", 400], ["Town", 150]]);
});

const ranges = ({ from, to, previous }) => [from, to, previous.from, previous.to];

test("a past month is compared with the whole month before", () => {
  const period = insightPeriod({ mode: "month", month: "2026-03" }, NOW);
  assert.deepEqual(ranges(period), ["2026-03-01", "2026-03-31", "2026-02-01", "2026-02-28"]);
  assert.equal(period.subtitle, "Mar 2026 vs Feb 2026");
  // A short month still takes all of a longer month before it.
  assert.equal(insightPeriod({ month: "2026-02" }, NOW).previous.to, "2026-01-31");
  // January looks back into the year before.
  assert.equal(insightPeriod({ month: "2026-01" }, NOW).previous.from, "2025-12-01");
  // Patterns stay on the last 6 months.
  assert.deepEqual(period.pattern, { from: "2026-07-01", to: "2026-12-09" });
});

test("an unfinished month stops at the end of a shorter month before", () => {
  const period = insightPeriod({}, new Date("2026-03-30T06:30:00Z"));
  assert.deepEqual(ranges(period), ["2026-03-01", "2026-03-30", "2026-02-01", "2026-02-28"]);
});

test("a year is compared with the same dates of the year before", () => {
  assert.deepEqual(ranges(insightPeriod({ mode: "year" }, NOW)), ["2026-01-01", "2026-12-09", "2025-01-01", "2025-12-09"]);
  const past = insightPeriod({ mode: "year", year: "2025" }, NOW);
  assert.deepEqual(ranges(past), ["2025-01-01", "2025-12-31", "2024-01-01", "2024-12-31"]);
  assert.equal(past.subtitle, "2025 vs 2024");
  assert.equal(insightPeriod({ mode: "year" }, new Date("2028-02-29T06:30:00Z")).previous.to, "2027-02-28");
});

test("custom dates are compared with as many days just before", () => {
  const period = insightPeriod({ mode: "custom", from: "2026-11-11", to: "2026-11-20" }, NOW);
  assert.deepEqual(ranges(period), ["2026-11-11", "2026-11-20", "2026-11-01", "2026-11-10"]);
  assert.deepEqual(period.pattern, { from: "2026-11-11", to: "2026-11-20" });
});

test("wrong or future periods are refused", () => {
  assert.throws(() => insightPeriod({ month: "2027-01" }, NOW), /future/);
  assert.throws(() => insightPeriod({ month: "2026-13" }, NOW), /month/);
  assert.throws(() => insightPeriod({ mode: "year", year: "2027" }, NOW), /future/);
  assert.throws(() => insightPeriod({ mode: "custom", from: "2026-12-05", to: "2026-12-01" }, NOW), /before/);
  assert.throws(() => insightPeriod({ mode: "week" }, NOW), /range/);
});

test("a year of insights is charted by month and leaves other years out", () => {
  const result = buildInsights({
    orders: [order("2025-03-02T10:00:00"), order("2025-12-31T23:30:00"), order("2026-01-01T00:10:00"), order("2024-05-01T10:00:00")],
    payments: [{ createdAt: at("2025-03-02T10:00:00"), method: "CASH", amount: 40 }],
    period: insightPeriod({ mode: "year", year: "2025" }, NOW),
    now: NOW,
  });
  assert.equal(result.trend.monthly, true);
  assert.equal(result.trend.rows.length, 12);
  assert.equal(result.trend.rows.at(-1).orders, 1);
  assert.equal(result.comparison.current.orders, 2);
  assert.equal(result.comparison.previous.orders, 1);
  assert.equal(result.weekdays.reduce((sum, row) => sum + row.orders, 0), 2);
  assert.equal(result.payments.length, 12);
  assert.equal(result.payments[2].cash, 40);
});
