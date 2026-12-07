// One place that decides how an order's payment state is described and coloured.
// Tones map to the theme tokens used by <Badge tone="...">.

export const getPaidAmount = (order) => Number(order?.paidAmount || 0);

export const getDueAmount = (order) =>
  Math.max(
    0,
    Number(order?.creditAmount || Number(order?.totalAmount || 0) - getPaidAmount(order)),
  );

export const getOrderStatus = (order) => {
  if (order?.paymentStatus === "PAID") {
    return { key: "paid", label: "Paid", tone: "success" };
  }

  if (order?.paymentMethod === "SHOP_CREDIT") {
    return { key: "credit", label: "On credit", tone: "danger" };
  }

  if (order?.paymentStatus === "PARTIAL") {
    return { key: "partial", label: "Part paid", tone: "warning" };
  }

  return { key: "pending", label: "Not paid", tone: "info" };
};

export const isOrderOpen = (order) => order?.paymentStatus !== "PAID";

export const methodTone = {
  CASH: "success",
  GPAY: "info",
  MIXED: "accent",
  SHOP_CREDIT: "danger",
  CREDIT: "danger",
  CUSTOMER_CREDIT: "accent",
};

export const transactionTypeMeta = {
  PAYMENT: { label: "Payment received", tone: "success" },
  PAYMENT_RECEIVED: { label: "Payment received", tone: "success" },
  CREDIT: { label: "Credit (due)", tone: "danger" },
  CUSTOMER_CREDIT: { label: "Customer credit", tone: "accent" },
  CHANGE_GIVEN: { label: "Change given", tone: "warning" },
};

export const getOrderItemsLabel = (order) => {
  const items = order?.items || [];

  if (items.length === 0) {
    return "Delivery order";
  }

  const first = items[0];
  const detail = Number(first.kg || 0) > 0 ? ` · ${first.kg} kg` : "";

  return items.length > 1
    ? `${first.name || "Item"} +${items.length - 1} more`
    : `${first.name || "Item"}${detail}`;
};
