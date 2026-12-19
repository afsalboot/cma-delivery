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

  // Customer said they'll send it by GPay (not shop pay later): shown as a red
  // "Pay later" with the GPay "G" (see StatusBadge).
  if (order?.payLaterVia === "GPAY") {
    return { key: "gpay-later", label: "Pay later", tone: "danger", gpay: true };
  }

  if (order?.paymentMethod === "SHOP_CREDIT") {
    return { key: "credit", label: "Pay later", tone: "danger" };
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
  CREDIT: { label: "Pay later (unpaid)", tone: "danger" },
  CUSTOMER_CREDIT: { label: "Advance kept", tone: "accent" },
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
    ? `${getItemName(first)} +${items.length - 1} more`
    : `${getItemName(first)}${detail}`;
};

// Every purchase is chicken. Older multi-purchase orders saved plain amounts as
// "Purchase 2", "Purchase 3"...; show those as "Chicken" too.
export const getItemName = (item) => {
  const name = String(item?.name || "").trim();

  return !name || /^purchase\s*\d*$/i.test(name) ? "Chicken" : name;
};
