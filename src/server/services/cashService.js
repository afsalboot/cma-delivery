import { handovers, transactions } from "../db";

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
    throw new Error("from and to are required");
  }

  const [rows, dayHandovers, cashInHand] = await Promise.all([
    moneyRows(from, to),
    handovers.find({ from, to }),
    getCashInHand(tzOffset),
  ]);

  return {
    day: { ...totals(rows), handedOver: sumAmounts(dayHandovers) },
    handovers: dayHandovers,
    cashInHand,
  };
};

export const createHandoverService = async ({ amount, notes = "" }) => {
  const value = Math.round(Number(amount) * 100) / 100;

  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Enter an amount above 0");
  }

  return handovers.create({ amount: value, notes: String(notes || "").slice(0, 200) });
};

export const deleteHandoverService = async (id) => {
  const removed = await handovers.remove(id);

  if (!removed) {
    throw new Error("Handover not found");
  }

  return removed;
};
