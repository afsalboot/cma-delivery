import { deliveries } from "../db";

const startOfToday = () => {
  const startOfDay = new Date();

  startOfDay.setHours(0, 0, 0, 0);

  return startOfDay.toISOString();
};

export const getDashboardStatsService = async () => {
  const allDeliveries = await deliveries.find({
    columns: "id, total_amount, paid_amount, credit_amount, payment_method",
  });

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
