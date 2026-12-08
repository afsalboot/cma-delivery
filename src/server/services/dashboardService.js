import { deliveries } from "../db";
import { istDateKey, istStartOfToday } from "@/lib/ist";
import { getDuesService } from "./duesService";
import {
  REPORT_COLUMNS,
  loadPaymentsByDelivery,
  getDailyReportService,
  getDailyRevenueChartService,
  getMonthlyReportService,
  getMonthlyRevenueChartService,
} from "./reportService";

const startOfToday = () => istStartOfToday().toISOString();

const round2 = (value) => Math.round(Number(value || 0) * 100) / 100;

/**
 * All-time numbers for Home. "Collected" and the Cash / GPay split come from
 * payment entries (same as Accounts "Received"); "to collect" uses the shared
 * dues rule (see src/lib/dues.js), same as /dues, /summary and /customers.
 */
export const getDashboardStatsService = async (preloaded = null, payments = null, dues = null) => {
  const [allDeliveries, paymentData, duesData] = await Promise.all([
    preloaded || deliveries.find({ columns: REPORT_COLUMNS }),
    payments || loadPaymentsByDelivery(),
    dues || getDuesService(),
  ]);

  const sum = (items, key) =>
    items.reduce((acc, item) => acc + Number(item[key] || 0), 0);
  const byMethod = (method) =>
    round2(sum(paymentData.rows.filter((row) => row.method === method), "amount"));

  return {
    totalDeliveries: allDeliveries.length,
    totalAmount: round2(sum(allDeliveries, "totalAmount")),
    totalCollected: round2(sum(paymentData.rows, "amount")),
    totalDue: duesData.total,
    duesCustomers: duesData.count,
    // Kept for older app builds that read `totalCredit` as "to collect".
    totalCredit: duesData.total,
    cashCollection: byMethod("CASH"),
    gpayCollection: byMethod("GPAY"),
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
  const [summaryRows, payments, dues, todayPending, todayCredit, customerCredits] = await Promise.all([
    deliveries.find({ columns: REPORT_COLUMNS, ascending: true }),
    loadPaymentsByDelivery(),
    getDuesService(),
    getTodayPendingOrdersService(),
    getTodayCreditOrdersService(),
    getCustomerCreditOrdersService(),
  ]);

  const [stats, daily, monthly, dailyChart, monthlyChart] = await Promise.all([
    getDashboardStatsService(summaryRows, payments, dues),
    getDailyReportService(summaryRows, payments),
    getMonthlyReportService(summaryRows, payments),
    getDailyRevenueChartService(summaryRows, payments),
    getMonthlyRevenueChartService(summaryRows, payments),
  ]);

  return {
    // IST day these numbers belong to; the app drops data from another day.
    dateKey: istDateKey(),
    dashboard: { stats, todayPending, todayCredit, customerCredits },
    daily,
    monthly,
    dailyChart,
    monthlyChart,
  };
};
