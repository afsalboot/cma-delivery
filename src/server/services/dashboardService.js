import { deliveries } from "../db";
import {
  REPORT_COLUMNS,
  getDailyReportService,
  getDailyRevenueChartService,
  getMonthlyReportService,
  getMonthlyRevenueChartService,
} from "./reportService";

const startOfToday = () => {
  const startOfDay = new Date();

  startOfDay.setHours(0, 0, 0, 0);

  return startOfDay.toISOString();
};

export const getDashboardStatsService = async (preloaded = null) => {
  const allDeliveries =
    preloaded ||
    (await deliveries.find({
      columns: "id, total_amount, paid_amount, credit_amount, payment_method",
    }));

  const sum = (items, key) =>
    items.reduce((acc, item) => acc + Number(item[key] || 0), 0);

  return {
    totalDeliveries: allDeliveries.length,
    totalAmount: sum(allDeliveries, "totalAmount"),
    totalCollected: sum(allDeliveries, "paidAmount"),
    totalCredit: sum(allDeliveries, "creditAmount"),
    cashCollection: sum(
      allDeliveries.filter((item) => item.paymentMethod === "CASH"),
      "paidAmount",
    ),
    gpayCollection: sum(
      allDeliveries.filter((item) => item.paymentMethod === "GPAY"),
      "paidAmount",
    ),
  };
};

export const getTodayPendingOrdersService = async () => {
  return await deliveries.find({
    withCustomer: true,
    filter: (query) =>
      query
        .gte("created_at", startOfToday())
        .eq("payment_status", "PENDING")
        // Mongo's $ne also matched documents with no payment method.
        .or("payment_method.is.null,payment_method.neq.SHOP_CREDIT"),
  });
};

export const getTodayCreditOrdersService = async () => {
  return await deliveries.find({
    withCustomer: true,
    filter: (query) =>
      query
        .gte("created_at", startOfToday())
        .eq("payment_method", "SHOP_CREDIT"),
  });
};

export const getCustomerCreditOrdersService = async () => {
  return await deliveries.find({
    withCustomer: true,
    filter: (query) => query.gt("customer_credit", 0),
  });
};

/**
 * Everything the dashboard and reports screens need, in one request.
 * The orders table is read once (summary columns) and every stat, report and
 * chart is computed from that; the three lists that need customer names run
 * alongside. Replaces five separate requests that each read every order.
 */
export const getDashboardBundleService = async () => {
  const [summaryRows, todayPending, todayCredit, customerCredits] = await Promise.all([
    deliveries.find({ columns: REPORT_COLUMNS, ascending: true }),
    getTodayPendingOrdersService(),
    getTodayCreditOrdersService(),
    getCustomerCreditOrdersService(),
  ]);

  const [stats, daily, monthly, dailyChart, monthlyChart] = await Promise.all([
    getDashboardStatsService(summaryRows),
    getDailyReportService(summaryRows),
    getMonthlyReportService(summaryRows),
    getDailyRevenueChartService(summaryRows),
    getMonthlyRevenueChartService(summaryRows),
  ]);

  return {
    dashboard: { stats, todayPending, todayCredit, customerCredits },
    daily,
    monthly,
    dailyChart,
    monthlyChart,
  };
};
