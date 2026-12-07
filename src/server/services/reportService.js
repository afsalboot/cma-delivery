import { deliveries } from "../db";

const DELIVERY_BOY_PAYOUT_PER_ORDER = 10;

export const REPORT_COLUMNS =
  "id, created_at, total_amount, paid_amount, credit_amount, payment_method, delivery_boy_payout_amount, delivery_boy_payout_paid";

const sumBy = (items, key) =>
  items.reduce((acc, item) => acc + Number(item[key] || 0), 0);

const getDeliveryBoyPayoutSummary = (allDeliveries) => {
  const summary = {
    totalOrders: allDeliveries.length,
    paidOrders: 0,
    pendingOrders: 0,
    payoutPerOrder: DELIVERY_BOY_PAYOUT_PER_ORDER,
    totalPayout: 0,
    paidPayout: 0,
    pendingPayout: 0,
  };

  for (const delivery of allDeliveries) {
    const payout = Number(
      delivery.deliveryBoyPayoutAmount ?? DELIVERY_BOY_PAYOUT_PER_ORDER,
    );

    if (delivery.deliveryBoyPayoutPaid) {
      summary.paidOrders += 1;
      summary.paidPayout += payout;
    } else {
      summary.pendingOrders += 1;
      summary.pendingPayout += payout;
    }
  }

  summary.totalPayout = summary.pendingPayout;

  return summary;
};

// `preloaded` lets the dashboard bundle reuse one query for every report.
const generateReport = async (startDate, preloaded = null) => {
  const allDeliveries = preloaded || (await deliveries.find({ columns: REPORT_COLUMNS }));
  const periodDeliveries = allDeliveries.filter(
    (delivery) => new Date(delivery.createdAt) >= startDate,
  );

  const breakdown = new Map();

  for (const delivery of periodDeliveries) {
    const method = delivery.paymentMethod ?? "PENDING";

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
    entry.collected += Number(delivery.paidAmount || 0);
    entry.credit += Number(delivery.creditAmount || 0);
  }

  return {
    totalOrders: periodDeliveries.length,
    totalRevenue: sumBy(periodDeliveries, "totalAmount"),
    totalCollected: sumBy(periodDeliveries, "paidAmount"),
    totalCredit: sumBy(periodDeliveries, "creditAmount"),
    paymentBreakdown: [...breakdown.values()].sort(
      (first, second) =>
        second.collected - first.collected || second.billed - first.billed,
    ),
    deliveryBoyPayout: getDeliveryBoyPayoutSummary(allDeliveries),
  };
};

const startOfToday = () => {
  const today = new Date();

  today.setHours(0, 0, 0, 0);

  return today;
};

const startOfMonth = () => {
  const now = new Date();

  return new Date(now.getFullYear(), now.getMonth(), 1);
};

export const getDailyReportService = async (preloaded = null) =>
  generateReport(startOfToday(), preloaded);

export const getMonthlyReportService = async (preloaded = null) =>
  generateReport(startOfMonth(), preloaded);

/**
 * Pays the delivery boy. With no `amount`, every unpaid order is paid.
 * With an `amount` (partial payout), the oldest unpaid orders are paid first,
 * as many whole orders as the amount covers (amount is rounded down to a
 * multiple of the per-order payout).
 */
export const takeDeliveryBoyPayoutService = async ({ amount } = {}) => {
  const patch = {
    deliveryBoyPayoutAmount: DELIVERY_BOY_PAYOUT_PER_ORDER,
    deliveryBoyPayoutPaid: true,
    deliveryBoyPayoutPaidAt: new Date().toISOString(),
  };
  const unpaid = (query) => query.eq("delivery_boy_payout_paid", false);

  if (amount === undefined || amount === null || amount === "") {
    const paidOrders = await deliveries.updateWhere(patch, unpaid);

    return { paidOrders, paidAmount: paidOrders * DELIVERY_BOY_PAYOUT_PER_ORDER, remainingOrders: 0 };
  }

  const orderCount = Math.floor(Number(amount) / DELIVERY_BOY_PAYOUT_PER_ORDER);

  if (!(orderCount > 0)) {
    throw new Error(`Pay at least ${DELIVERY_BOY_PAYOUT_PER_ORDER} (one order)`);
  }

  const pending = await deliveries.find({ columns: "id, created_at", filter: unpaid, ascending: true });

  if (pending.length === 0) {
    throw new Error("Nothing to pay");
  }

  const ids = pending.slice(0, orderCount).map((delivery) => delivery._id);
  const paidOrders = await deliveries.updateWhere(patch, (query) => unpaid(query).in("id", ids));

  return {
    paidOrders,
    paidAmount: paidOrders * DELIVERY_BOY_PAYOUT_PER_ORDER,
    remainingOrders: pending.length - paidOrders,
  };
};

// Groups by UTC date prefix, matching Mongo's $dateToString default.
const getRevenueChart = async (keyLength, keyName, preloaded = null) => {
  const allDeliveries =
    preloaded ||
    (await deliveries.find({
      columns: "id, created_at, total_amount, paid_amount, credit_amount",
      ascending: true,
    }));
  const groups = new Map();

  for (const delivery of allDeliveries) {
    const key = delivery.createdAt.slice(0, keyLength);

    if (!groups.has(key)) {
      groups.set(key, { [keyName]: key, revenue: 0, collected: 0, credit: 0 });
    }

    const entry = groups.get(key);

    entry.revenue += Number(delivery.totalAmount || 0);
    entry.collected += Number(delivery.paidAmount || 0);
    entry.credit += Number(delivery.creditAmount || 0);
  }

  return [...groups.values()].sort((first, second) =>
    first[keyName].localeCompare(second[keyName]),
  );
};

export const getDailyRevenueChartService = (preloaded = null) =>
  getRevenueChart(10, "date", preloaded);

export const getMonthlyRevenueChartService = (preloaded = null) =>
  getRevenueChart(7, "month", preloaded);
