import { deliveries, transactions } from "../db";
import { orderDue } from "@/lib/dues";
import { buildInsights, insightPeriod } from "@/lib/insights";
import { rangeChart, validateRange } from "@/lib/periods";
import { addDaysToKey, istDateKey, istDayStart, istMonthKey, istStartOfMonth, istStartOfToday } from "@/lib/ist";
import { loadDueOrders } from "./duesService";
import { getPayPerOrder } from "./shopService";
import { DEFAULT_SHOP } from "@/utils/shop";


export const REPORT_COLUMNS =
  "id, created_at, total_amount, paid_amount, credit_amount, payment_method, payment_status, delivery_boy_payout_amount, delivery_boy_payout_paid";

const round2 = (value) => Math.round(Number(value || 0) * 100) / 100;

const sumBy = (items, key) =>
  items.reduce((acc, item) => acc + Number(item[key] || 0), 0);

// Rule used on every screen: "collected" is the sum of PAYMENT entries (the
// same rows Accounts shows as "Received"). A payment entry records the bill
// amount only, so change handed back and extra money kept as customer
// balance are never counted as collected. Old orders imported from the first
// version can carry extra payment rows, so collected can pass 100% of billed;
// screens cap the bar at 100% and say how much is extra.
export const loadPaymentsByDelivery = async () => {
  const rows = await transactions.find({
    columns: "id, created_at, delivery_id, amount, method",
    filter: (query) => query.eq("type", "PAYMENT"),
  });
  const byDelivery = new Map();

  for (const row of rows) {
    const key = String(row.delivery || "");
    byDelivery.set(key, (byDelivery.get(key) || 0) + Number(row.amount || 0));
  }

  return { rows, byDelivery };
};

const collectedFor = (delivery, payments) => payments.byDelivery.get(String(delivery._id)) || 0;

// Each order keeps the pay it was made with (Settings: pay per order);
// payoutPerOrder is today's rate, for new orders.
const getDeliveryBoyPayoutSummary = (allDeliveries, payoutPerOrder) => {
  const summary = {
    totalOrders: allDeliveries.length,
    paidOrders: 0,
    pendingOrders: 0,
    payoutPerOrder,
    totalPayout: 0,
    paidPayout: 0,
    pendingPayout: 0,
    // Pay of each unpaid order, oldest first: a part payout pays these in order.
    pendingAmounts: [],
  };

  const pending = [];

  for (const delivery of allDeliveries) {
    const payout = Number(delivery.deliveryBoyPayoutAmount ?? payoutPerOrder);

    if (delivery.deliveryBoyPayoutPaid) {
      summary.paidOrders += 1;
      summary.paidPayout += payout;
    } else {
      summary.pendingOrders += 1;
      summary.pendingPayout += payout;
      pending.push({ at: new Date(delivery.createdAt).getTime(), payout });
    }
  }

  summary.pendingAmounts = pending.sort((a, b) => a.at - b.at).map((item) => item.payout);
  summary.paidPayout = round2(summary.paidPayout);
  summary.pendingPayout = round2(summary.pendingPayout);
  summary.totalPayout = summary.pendingPayout;

  return summary;
};

// `preloaded` lets the dashboard bundle reuse one query for every report.
// endDate (exclusive) is optional: open-ended "since startDate" otherwise.
const generateReport = async (startDate, preloaded = null, preloadedPayments = null, endDate = null) => {
  const [allDeliveries, payments] = await Promise.all([
    preloaded || deliveries.find({ columns: REPORT_COLUMNS }),
    preloadedPayments || loadPaymentsByDelivery(),
  ]);
  const periodDeliveries = allDeliveries.filter((delivery) => {
    const created = new Date(delivery.createdAt);
    return created >= startDate && (!endDate || created < endDate);
  });

  const breakdown = new Map();
  let totalCollected = 0;
  let totalCredit = 0;

  for (const delivery of periodDeliveries) {
    // Paid orders saved without a method (old data) aren't "not paid".
    const method = delivery.paymentMethod ?? (delivery.paymentStatus === "PAID" ? "OTHER" : "PENDING");
    const collected = collectedFor(delivery, payments);
    const due = orderDue(delivery);

    if (!breakdown.has(method)) {
      breakdown.set(method, {
        method,
        orders: 0,
        billed: 0,
        collected: 0,
        credit: 0,
      });
    }

    const entry = breakdown.get(method);

    entry.orders += 1;
    entry.billed += Number(delivery.totalAmount || 0);
    entry.collected += collected;
    entry.credit += due;
    totalCollected += collected;
    totalCredit += due;
  }

  return {
    totalOrders: periodDeliveries.length,
    totalRevenue: round2(sumBy(periodDeliveries, "totalAmount")),
    totalCollected: round2(totalCollected),
    // Still owed on this period's orders (unpaid + part-paid).
    totalCredit: round2(totalCredit),
    paymentBreakdown: [...breakdown.values()]
      .map((entry) => ({ ...entry, billed: round2(entry.billed), collected: round2(entry.collected), credit: round2(entry.credit) }))
      .sort((first, second) => second.collected - first.collected || second.billed - first.billed),
    deliveryBoyPayout: getDeliveryBoyPayoutSummary(allDeliveries, await getPayPerOrder().catch(() => DEFAULT_SHOP.payPerOrder)),
  };
};

export const getDailyReportService = async (preloaded = null, payments = null) =>
  generateReport(istStartOfToday(), preloaded, payments);

export const getMonthlyReportService = async (preloaded = null, payments = null) =>
  generateReport(istStartOfMonth(), preloaded, payments);

/**
 * Pays the delivery boy. With no `amount`, every unpaid order is paid.
 * With an `amount` (part payout), the oldest unpaid orders are paid first,
 * whole orders only, as many as the amount covers. Each order is paid at the
 * rate it was made with.
 */
export const takeDeliveryBoyPayoutService = async ({ amount } = {}) => {
  const patch = {
    deliveryBoyPayoutPaid: true,
    deliveryBoyPayoutPaidAt: new Date().toISOString(),
  };
  const unpaid = (query) => query.eq("delivery_boy_payout_paid", false);
  const pending = await deliveries.find({
    columns: "id, created_at, delivery_boy_payout_amount",
    filter: unpaid,
    ascending: true,
  });

  if (pending.length === 0) {
    throw new Error("There is nothing to pay right now.");
  }

  const payOf = (delivery) => Number(delivery.deliveryBoyPayoutAmount || 0);
  let chosen = pending;

  if (amount !== undefined && amount !== null && amount !== "") {
    const budget = Number(amount);
    chosen = [];
    let sum = 0;

    for (const delivery of pending) {
      if (sum + payOf(delivery) > budget + 0.001) break;
      sum += payOf(delivery);
      chosen.push(delivery);
    }

    if (chosen.length === 0) {
      throw new Error(`Pay at least ₹${payOf(pending[0])} (the pay for the oldest order).`);
    }
  }

  const ids = chosen.map((delivery) => delivery._id);
  const paidOrders = await deliveries.updateWhere(patch, (query) => unpaid(query).in("id", ids));
  const paidAmount = round2(chosen.slice(0, paidOrders).reduce((total, delivery) => total + payOf(delivery), 0));

  return {
    paidOrders,
    paidAmount,
    remainingOrders: pending.length - paidOrders,
  };
};

// Groups by IST day / month. The daily chart is the last 12 calendar days
// (today included, empty days as zero); the monthly chart is every month with
// orders, plus the current one.
const CHART_DAYS = 12;

const getRevenueChart = async (keyOf, keyName, preloaded = null, preloadedPayments = null) => {
  const [allDeliveries, payments] = await Promise.all([
    preloaded || deliveries.find({ columns: REPORT_COLUMNS, ascending: true }),
    preloadedPayments || loadPaymentsByDelivery(),
  ]);
  const groups = new Map();
  const entryFor = (key) => {
    if (!groups.has(key)) {
      groups.set(key, { [keyName]: key, revenue: 0, collected: 0, credit: 0 });
    }
    return groups.get(key);
  };

  for (const delivery of allDeliveries) {
    const entry = entryFor(keyOf(delivery.createdAt));

    entry.revenue += Number(delivery.totalAmount || 0);
    entry.collected += collectedFor(delivery, payments);
    entry.credit += orderDue(delivery);
  }

  return { groups, entryFor };
};

const roundEntry = (entry) => ({
  ...entry,
  revenue: round2(entry.revenue),
  collected: round2(entry.collected),
  credit: round2(entry.credit),
});

export const getDailyRevenueChartService = async (preloaded = null, payments = null) => {
  const { entryFor } = await getRevenueChart(istDateKey, "date", preloaded, payments);
  const today = istDateKey();

  return Array.from({ length: CHART_DAYS }, (_, index) =>
    roundEntry(entryFor(addDaysToKey(today, index - (CHART_DAYS - 1)))),
  );
};

export const getMonthlyRevenueChartService = async (preloaded = null, payments = null) => {
  const { groups, entryFor } = await getRevenueChart(istMonthKey, "month", preloaded, payments);

  entryFor(istMonthKey());

  return [...groups.values()]
    .sort((first, second) => first.month.localeCompare(second.month))
    .slice(-12)
    .map(roundEntry);
};

// Insights (Reports → "More insights"). Reads the orders and
// payment entries it needs plus every open order; the maths is in src/lib/insights.js.
const INSIGHT_COLUMNS =
  "id, customer_id, place, items, delivery_date, created_at, total_amount, paid_amount, credit_amount, customer_credit, payment_status, customer:customers(id, name, place)";

// `pick`: { mode, month, year, from, to }, see insightPeriod.
export const getInsightsService = async ({ now = new Date(), ...pick } = {}) => {
  const period = insightPeriod(pick, now);
  const dayStart = (key) => istDayStart(key).toISOString();
  const firstDay = period.previous.from < period.pattern.from ? period.previous.from : period.pattern.from;
  const lastDay = period.to > period.pattern.to ? period.to : period.pattern.to;

  const [orders, payments, openOrders, firstOrderAt] = await Promise.all([
    deliveries.find({
      columns: INSIGHT_COLUMNS,
      filter: (query) => query.gte("created_at", dayStart(firstDay)).lt("created_at", dayStart(addDaysToKey(lastDay, 1))),
    }),
    transactions.find({
      columns: "id, created_at, amount, method",
      filter: (query) =>
        query
          .eq("type", "PAYMENT")
          .gte("created_at", dayStart(period.pattern.from))
          .lt("created_at", dayStart(addDaysToKey(period.pattern.to, 1))),
    }),
    loadDueOrders(),
    deliveries.firstCreatedAt(),
  ]);

  return {
    ...buildInsights({ orders, openOrders, payments, period, now }),
    // The month/year switcher stops here: nothing was recorded earlier.
    firstMonth: istMonthKey(firstOrderAt || now),
  };
};

/**
 * Report for any IST date range (inclusive keys): totals, how customers
 * paid, and the trend chart (see rangeChart for its shape). Payout figures
 * are all-time, as on the dashboard.
 */
export const getPeriodReportService = async ({ from, to, now = new Date() } = {}) => {
  const range = validateRange({ from, to }, now);
  const start = istDayStart(range.from);
  const end = istDayStart(addDaysToKey(range.to, 1));
  // Short ranges chart the 12 days ending on `to`, so read from there.
  const readFrom = range.days < 7 ? istDayStart(addDaysToKey(range.to, -11)) : start;

  const [allDeliveries, payments] = await Promise.all([
    deliveries.find({ columns: REPORT_COLUMNS, ascending: true }),
    loadPaymentsByDelivery(),
  ]);

  const report = await generateReport(start, allDeliveries, payments, end);
  const chartOrders = allDeliveries.filter((delivery) => {
    const created = new Date(delivery.createdAt);
    return created >= readFrom && created < end;
  });

  return {
    range,
    report,
    chart: rangeChart({ orders: chartOrders, collectedOf: (delivery) => collectedFor(delivery, payments), from: range.from, to: range.to, now }),
  };
};
