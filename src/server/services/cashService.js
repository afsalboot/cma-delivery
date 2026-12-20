import { deliveries, handovers, transactions } from "../db";
import { orderDue } from "@/lib/dues";
import { getDuesService } from "./duesService";

// Cash the delivery boy is carrying, and what he collected on a given day.
//
// Cash in hand = cash payments received - cash change given back - cash
// handed over at the shop. Counting starts on the day of the first handover
// (or today, before any handover exists), so old history before this feature
// doesn't show up as cash in hand.

const MONEY_TYPES = ["PAYMENT", "PAYMENT_RECEIVED", "CHANGE_GIVEN"];

/** Start of the local day containing `time`; tzOffset = Date#getTimezoneOffset(). */
const localDayStart = (time, tzOffset) => {
  const local = new Date(new Date(time).getTime() - tzOffset * 60000);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() + tzOffset * 60000).toISOString();
};

const moneyRows = (from, to) =>
  transactions.find({
    filter: (query) => {
      let filtered = query.in("type", MONEY_TYPES).in("method", ["CASH", "GPAY"]);

      if (from) {
        filtered = filtered.gte("created_at", from);
      }

      if (to) {
        filtered = filtered.lt("created_at", to);
      }

      return filtered;
    },
  });

const totals = (rows) =>
  rows.reduce(
    (sum, row) => {
      const amount = Number(row.amount || 0);

      if (row.type === "CHANGE_GIVEN") {
        if (row.method === "CASH") {
          sum.change += amount;
        }
      } else if (row.method === "CASH") {
        sum.cash += amount;
      } else if (row.method === "GPAY") {
        sum.gpay += amount;
      }

      return sum;
    },
    { cash: 0, gpay: 0, change: 0 },
  );

const round2 = (value) => Math.round(Number(value || 0) * 100) / 100;
const sumBy = (list, key) => list.reduce((sum, item) => sum + Number(item[key] || 0), 0);

// Orders delivered that day (delivery date, or created time when none saved).
const ordersOfDay = (from, to) =>
  deliveries.find({
    columns: "id, delivery_date, created_at, total_amount, paid_amount, credit_amount, payment_status",
    filter: (query) =>
      query.or(
        `and(delivery_date.gte.${from},delivery_date.lt.${to}),and(delivery_date.is.null,created_at.gte.${from},created_at.lt.${to})`,
      ),
  });

// Old pending collected that day for someone else (shop, father, another
// boy), grouped by who it is for. Not in cash in hand: it is passed on.
const oldDueOfDay = async (from, to) => {
  const rows = await deliveries.find({
    columns: "id, invoice_number, old_due_amount, old_due_for, old_due_at, customer:customers(id, name)",
    filter: (query) => query.gt("old_due_amount", 0).gte("old_due_at", from).lt("old_due_at", to),
    orderBy: "old_due_at",
    ascending: true,
  });
  const byPerson = new Map();

  for (const order of rows) {
    const key = String(order.oldDueFor || "").trim() || "Not said";
    byPerson.set(key, round2((byPerson.get(key) || 0) + Number(order.oldDueAmount || 0)));
  }

  return {
    total: round2(sumBy(rows, "oldDueAmount")),
    byPerson: [...byPerson].map(([name, amount]) => ({ name, amount })),
    rows: rows.map((order) => ({
      id: order._id,
      invoiceNumber: order.invoiceNumber,
      customer: order.customer?.name || "",
      amount: Number(order.oldDueAmount || 0),
      for: order.oldDueFor || "",
      at: order.oldDueAt,
    })),
  };
};

const sumAmounts = (list) => list.reduce((sum, item) => sum + Number(item.amount || 0), 0);

export const getCashInHand = async (tzOffset = 0) => {
  const earliest = await handovers.earliest();
  const since = localDayStart(earliest && new Date(earliest) < new Date() ? earliest : new Date(), tzOffset);
  const [rows, handed] = await Promise.all([moneyRows(since), handovers.find({ from: since })]);
  const { cash, change } = totals(rows);

  return {
    since,
    amount: Math.round((cash - change - sumAmounts(handed)) * 100) / 100,
  };
};

/** Money for one day (from/to are ISO times of the local day) + cash in hand. */
export const getCashSummaryService = async ({ from, to, tzOffset = 0 }) => {
  if (!from || !to) {
    throw new Error("Choose a start date and an end date.");
  }

  const [rows, dayHandovers, cashInHand, dayOrders, dues, oldDue] = await Promise.all([
    moneyRows(from, to),
    handovers.find({ from, to }),
    getCashInHand(tzOffset),
    ordersOfDay(from, to),
    getDuesService({ since: from }),
    oldDueOfDay(from, to),
  ]);

  return {
    day: { ...totals(rows), handedOver: sumAmounts(dayHandovers) },
    handovers: dayHandovers,
    cashInHand,
    orders: {
      count: dayOrders.length,
      total: round2(sumBy(dayOrders, "totalAmount")),
      unpaid: round2(dayOrders.reduce((sum, order) => sum + orderDue(order), 0)),
    },
    dues,
    oldDue,
  };
};

export const createHandoverService = async ({ amount, notes = "" }) => {
  const value = Math.round(Number(amount) * 100) / 100;

  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Enter an amount above ₹0.");
  }

  return handovers.create({ amount: value, notes: String(notes || "").slice(0, 200) });
};

export const deleteHandoverService = async (id) => {
  const removed = await handovers.remove(id);

  if (!removed) {
    throw new Error("This handover was already removed. Pull down to refresh.");
  }

  return removed;
};
