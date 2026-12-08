import { test } from "node:test";
import assert from "node:assert/strict";

import { presetRange, rangeChart, rangeLabel, validateRange } from "./periods.js";

// Wednesday 9 Dec 2026, 12:00 IST.
const NOW = new Date("2026-12-09T06:30:00Z");

test("presets give IST date ranges (week starts Monday)", () => {
  assert.deepEqual(presetRange("today", NOW), { from: "2026-12-09", to: "2026-12-09" });
  assert.deepEqual(presetRange("yesterday", NOW), { from: "2026-12-08", to: "2026-12-08" });
  assert.deepEqual(presetRange("week", NOW), { from: "2026-12-07", to: "2026-12-09" });
  assert.deepEqual(presetRange("last7", NOW), { from: "2026-12-03", to: "2026-12-09" });
  assert.deepEqual(presetRange("month", NOW), { from: "2026-12-01", to: "2026-12-09" });
  assert.deepEqual(presetRange("lastMonth", NOW), { from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(presetRange("last30", NOW), { from: "2026-11-10", to: "2026-12-09" });
  assert.deepEqual(presetRange("year", NOW), { from: "2026-01-01", to: "2026-12-09" });
});

test("late night in India is already the next day", () => {
  // 8 Dec 19:00 UTC = 9 Dec 00:30 IST.
  assert.deepEqual(presetRange("today", new Date("2026-12-08T19:00:00Z")), { from: "2026-12-09", to: "2026-12-09" });
});

test("range labels", () => {
  assert.equal(rangeLabel({ from: "2026-12-09", to: "2026-12-09" }, NOW), "9 Dec");
  assert.equal(rangeLabel({ from: "2025-12-01", to: "2026-01-05" }, NOW), "1 Dec 2025 – 5 Jan");
});

test("custom ranges are checked", () => {
  assert.deepEqual(validateRange({ from: "2026-12-01", to: "2026-12-09" }, NOW), { from: "2026-12-01", to: "2026-12-09", days: 9 });
  // An end date in the future is cut to today.
  assert.equal(validateRange({ from: "2026-12-01", to: "2026-12-31" }, NOW).to, "2026-12-09");
  assert.throws(() => validateRange({ from: "2026-12-09", to: "2026-12-01" }, NOW), /on or before/);
  assert.throws(() => validateRange({ from: "2026-12-10", to: "2026-12-12" }, NOW), /future/);
  assert.throws(() => validateRange({ from: "2020-01-01", to: "2026-12-09" }, NOW), /3 years/);
  assert.throws(() => validateRange({ from: "", to: "2026-12-09" }, NOW), /Pick/);
});

const order = (ist, total = 100) => ({
  createdAt: new Date(new Date(`${ist}Z`).getTime() - 330 * 60000).toISOString(),
  totalAmount: total,
  paidAmount: 0,
  paymentStatus: "PENDING",
});

test("short ranges show the 12 days ending on the last day", () => {
  const chart = rangeChart({ orders: [order("2026-12-09T09:00:00")], from: "2026-12-09", to: "2026-12-09", now: NOW });
  assert.equal(chart.granularity, "day");
  assert.equal(chart.points.length, 12);
  assert.equal(chart.points[0].key, "2026-11-28");
  assert.equal(chart.points.at(-1).revenue, 100);
  assert.equal(chart.points.at(-1).credit, 100);
});

test("a month is one bar per day; a long range is one bar per month", () => {
  const month = rangeChart({ orders: [], from: "2026-11-01", to: "2026-11-30", now: NOW });
  assert.equal(month.points.length, 30);

  const year = rangeChart({
    orders: [order("2026-03-15T10:00:00", 200), order("2026-03-20T10:00:00", 50)],
    collectedOf: () => 10,
    from: "2026-01-01",
    to: "2026-12-09",
    now: NOW,
  });
  assert.equal(year.granularity, "month");
  assert.equal(year.points.length, 12);
  assert.deepEqual(
    { key: year.points[2].key, revenue: year.points[2].revenue, collected: year.points[2].collected },
    { key: "2026-03", revenue: 250, collected: 20 },
  );
});
