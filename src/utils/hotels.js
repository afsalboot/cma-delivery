import { istDateKey } from "@/lib/ist";

import { formatCurrency } from "./format";

// Small helpers for the hotels screens. Dates are YYYY-MM-DD strings in
// India time (IST), which is how the ledger stores its business dates, so
// "today" and month boundaries match the server whatever the phone's zone.

export const toDateKey = (date = new Date()) => istDateKey(date);

export const todayKey = () => istDateKey();

/** { from, to } for an IST calendar month; offset 0 = this month, -1 = last month. */
export const monthRange = (offset = 0) => {
  const [year, month] = istDateKey().split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1 + offset, 1));
  const last = new Date(Date.UTC(year, month + offset, 0));
  return { from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) };
};

/** "12 Dec 2026" from a YYYY-MM-DD key (no timezone shift). */
export const formatDay = (key) => {
  if (!key) {
    return "—";
  }

  const [y, m, d] = String(key).slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

/** Pending text: positive = due, negative = advance. */
export const pendingLabel = (amount) =>
  Number(amount) < 0 ? `Advance ${formatCurrency(-amount)}` : formatCurrency(amount);

export const pendingTone = (amount) => (Number(amount) < 0 ? "success" : Number(amount) > 0 ? "danger" : "neutral");

export const entryLabel = (entry) => {
  switch (entry.type) {
    case "opening":
      return "Old balance brought forward";
    case "supply":
      return `Chicken bill ${entry.billNumber || ""}`.trim();
    case "payment":
      return `Paid by ${entry.mode === "upi" ? "UPI" : "cash"}`;
    case "food":
      return "Food taken";
    case "adjust":
      return entry.direction === "plus" ? "Balance fix (added)" : "Balance fix (removed)";
    default:
      return entry.type;
  }
};

export const statusMeta = {
  paid: { label: "Paid", tone: "success" },
  partly: { label: "Part paid", tone: "warning" },
  due: { label: "Not paid", tone: "danger" },
};

/** How a hotel pays, in plain words: daily = pays each bill, credit = pays later. */
export const payModeLabel = (mode) => (mode === "daily" ? "Pays daily" : "Pays later");

export const newId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** A hotel bill in the shape the PDF bill builder expects. */
export const hotelBillAsOrder = ({ bill, hotel, status, billPayment }) => {
  const paid = Number(status?.paidAmount || 0);
  const amount = Number(bill.amount || 0);

  return {
    _id: bill._id,
    invoiceNumber: bill.billNumber,
    deliveryDate: `${bill.date}T12:00:00`,
    updatedAt: bill.updatedAt,
    customer: { _id: hotel._id, name: hotel.name, phone: hotel.phone, place: hotel.place },
    place: hotel.place,
    items: bill.items?.length ? bill.items : [{ name: "Chicken", amount }],
    totalAmount: amount,
    paidAmount: paid,
    paymentStatus: paid >= amount ? "PAID" : paid > 0 ? "PARTIAL" : "PENDING",
    paymentMethod: billPayment ? (billPayment.mode === "upi" ? "GPAY" : "CASH") : null,
  };
};
