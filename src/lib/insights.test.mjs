import { test } from "node:test";
import assert from "node:assert/strict";

import { duesAgeing, hourPattern, monthComparison, ordersPerDay, paymentsByMonth, topThisMonth, weekdayPattern } from "./insights.js";

// 9 Dec 2026, 12:00 IST.
const NOW = new Date("2026-12-09T06:30:00Z");
const at = (ist) => new Date(new Date(`${ist}Z`).getTime() - 330 * 60000).toISOString();
const order = (ist, over = {}) => ({ _id: Math.random().toString(36), createdAt: at(ist), totalAmount: 100, paidAmount: 100, paymentStatus: "PAID", ...over });

test("month comparison uses the same days of last month", () => {
  const result = monthComparison(
    [
      order("2026-12-02T10:00:00", { totalAmount: 300, items: [{ kg: 2, pricePerKg: 150 }] }),
      order("2026-12-09T09:00:00", { totalAmount: 100 }),
      order("2026-11-05T10:00:00", { totalAmount: 200 }),
      order("2026-11-20T10:00:00", { totalAmount: 900 }), // after the 9th: not compared
    ],
    NOW,
  );
  assert.equal(result.throughDay, 9);
  assert.deepEqual(result.current, { orders: 2, billed: 400, avgOrder: 200, kg: 2, avgRate: 150 });
  assert.equal(result.previous.orders, 1);
  assert.equal(result.previous.billed, 200);
});

test("orders per day keeps empty days and counts by IST date", () => {
  // 00:30 IST on 9 Dec is still 8 Dec in UTC.
  const rows = ordersPerDay([order("2026-12-09T00:30:00"), order("2026-12-01T12:00:00")], NOW, 10);
  assert.equal(rows.length, 10);
  assert.equal(rows.at(-1).date, "2026-12-09");
  assert.equal(rows.at(-1).orders, 1);
  assert.equal(rows.find((row) => row.date === "2026-12-01").orders, 1);
  assert.equal(rows.find((row) => row.date === "2026-12-05").orders, 0);
});

test("weekday pattern counts orders inside the window", () => {
  // 6 Dec 2026 is a Sunday; 1 Nov is outside a 14-day window.
  const rows = weekdayPattern([order("2026-12-06T10:00:00"), order("2026-11-29T10:00:00"), order("2026-11-01T10:00:00")], NOW, 14);
  assert.equal(rows[0].day, "Sun");
  assert.equal(rows[0].orders, 2);
  assert.equal(rows[0].billed, 200);
  assert.equal(rows[1].orders, 0);
});

test("hour pattern trims to the busy hours", () => {
  const rows = hourPattern([order("2026-12-08T09:15:00"), order("2026-12-08T13:40:00"), order("2026-12-07T13:05:00")], NOW);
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
    NOW,
    3,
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

test("top customers and places this month", () => {
  const a = { _id: "a", name: "Afsal" };
  const b = { _id: "b", name: "Binu" };
  const { customers, places } = topThisMonth(
    [
      order("2026-12-02T10:00:00", { customer: a, place: "Ppm", totalAmount: 300 }),
      order("2026-12-03T10:00:00", { customer: b, place: "ppm ", totalAmount: 100 }),
      order("2026-12-04T10:00:00", { customer: b, place: "Town", totalAmount: 150 }),
      order("2026-11-04T10:00:00", { customer: b, place: "Town", totalAmount: 999 }),
    ],
    NOW,
  );
  assert.deepEqual(customers.map((row) => [row.name, row.billed, row.orders]), [["Afsal", 300, 1], ["Binu", 250, 2]]);
  assert.deepEqual(places.map((row) => [row.name, row.billed]), [["Ppm", 400], ["Town", 150]]);
});
