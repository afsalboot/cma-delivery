export const paymentMethodLabels = {
  CASH: "Cash",
  GPAY: "GPay",
  CREDIT: "Pay later",
  SHOP_CREDIT: "Pay later",
  CUSTOMER_CREDIT: "Advance used",
  MIXED: "Mixed",
  OTHER: "Other",
};

export const paymentStatusLabels = {
  PENDING: "Not paid",
  PAID: "Paid",
  PARTIAL: "Part paid",
  CREDIT: "Pay later",
};

const fallbackLabel = (value, fallback) => {
  if (!value) {
    return fallback;
  }

  return String(value)
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
};

export const formatPaymentMethod = (method, fallback = "Not paid") =>
  paymentMethodLabels[method] || fallbackLabel(method, fallback);

export const formatPaymentStatus = (status, fallback = "Not paid") =>
  paymentStatusLabels[status] || fallbackLabel(status, fallback);
