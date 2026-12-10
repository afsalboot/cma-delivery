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
      return "Earlier due";
    case "supply":
      return `Chicken bill ${entry.billNumber || ""}`.trim();
    case "payment":
      return `Paid by ${entry.mode === "upi" ? "UPI" : "cash"}`;
    case "food":
      return "Food taken";
    case "adjust":
      return entry.direction === "plus" ? "Due corrected (+)" : "Due corrected (−)";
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

/** A bill unpaid for more than this many days counts as late. */
export const LATE_DAYS = 15;

/** "Rice N Fish" -> "RN". */
export const initials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() || "")
    .join("") || "?";

const dayWord = (days) => `${days} ${days === 1 ? "day" : "days"}`;

/** Colours and words for a hotel card: late / owing / advance / all paid. */
export const hotelState = (hotel) => {
  const days = hotel.oldestDueDays ?? 0;

  if (hotel.pending > 0 && days > LATE_DAYS) {
    return {
      border: "border-l-danger",
      avatar: "bg-danger-soft text-danger",
      amountTone: "text-danger",
      amountLabel: "to collect",
      pill: "bg-danger-soft text-danger",
      pillText: `Late · ${dayWord(days)}`,
    };
  }

  if (hotel.pending > 0) {
    return {
      border: "border-l-warning",
      avatar: "bg-warning-soft text-warning",
      amountTone: "text-ink",
      amountLabel: "to collect",
      pill: "bg-warning-soft text-warning",
      pillText: days > 0 ? `Unpaid ${dayWord(days)}` : "Unpaid today",
    };
  }

  return {
    border: "border-l-success",
    avatar: "bg-success-soft text-success",
    amountTone: "text-success",
    amountLabel: hotel.pending < 0 ? "paid in advance" : "nothing to collect",
    pill: "bg-success-soft text-success",
    pillText: hotel.pending < 0 ? "Advance" : "All paid",
  };
};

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

/** Whole days from a YYYY-MM-DD key to today (IST). */
export const daysSince = (key) => {
  if (!key) return null;
  const toUtc = (value) => {
    const [y, m, d] = String(value).slice(0, 10).split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.max(0, Math.round((toUtc(todayKey()) - toUtc(key)) / 86400000));
};

/** "today" / "yesterday" / "3 days ago" from a YYYY-MM-DD key. */
export const relativeDay = (key) => {
  const days = daysSince(key);
  if (days === null) return "";
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
};

/** Age bar for an unpaid amount: share of the late limit, coloured by how late. */
export const ageBar = (days) => ({
  width: `${Math.min(100, Math.max(6, ((days ?? 0) / LATE_DAYS) * 100))}%`,
  tone: (days ?? 0) > LATE_DAYS ? "bg-danger" : "bg-warning",
});

/** WhatsApp reminder row for a hotel (sendDueReminder shape). */
export const hotelReminder = (hotel, due) => ({ id: hotel._id, name: hotel.name, phone: hotel.phone, due });
