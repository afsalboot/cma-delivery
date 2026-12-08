// Hotel ledger maths: balance, running passbook and bill-wise allocation.
// Pure functions (no I/O), shared by the API and the UI, unit-tested in
// allocate.test.mjs. All maths is done in paise (integers) to avoid
// floating-point drift; results are returned in rupees.
//
// Debits (what the hotel owes):   opening balance, supply, adjust "plus"
// Credits (what reduces it):      payment, food, adjust "minus"
// balance = opening + Σdebits − Σcredits   (negative = advance)

/**
 * @typedef {{ id: string, type: "supply"|"payment"|"food"|"adjust", amount: number,
 *   date: string, createdAt?: string, direction?: "plus"|"minus", billId?: string|null,
 *   allocatedTo?: string[], mode?: "cash"|"upi", note?: string, billNumber?: string }} LedgerEntry
 */

import { istDayStart } from "../ist.js";

export const OPENING_ID = "opening";

const toPaise = (value) => Math.round(Number(value || 0) * 100);
const toRupees = (paise) => paise / 100;
const dayMs = 24 * 60 * 60 * 1000;

const dateKey = (value) => String(value || "").slice(0, 10);

export const isDebit = (entry) => entry.type === "supply" || (entry.type === "adjust" && entry.direction === "plus");
export const isCredit = (entry) => !isDebit(entry);

/** Entries in passbook order: date, then entry time, then id. */
export const sortEntries = (entries = []) =>
  [...entries].sort(
    (a, b) =>
      dateKey(a.date).localeCompare(dateKey(b.date)) ||
      String(a.createdAt || "").localeCompare(String(b.createdAt || "")) ||
      String(a.id).localeCompare(String(b.id)),
  );

/** Current balance in rupees (negative = advance). */
export const computeBalance = ({ openingBalance = 0, entries = [] }) => {
  const paise = entries.reduce(
    (sum, entry) => sum + (isDebit(entry) ? 1 : -1) * toPaise(entry.amount),
    toPaise(openingBalance),
  );

  return toRupees(paise);
};

/**
 * Passbook rows with a running balance. Opening balance is the first row.
 * With `from`/`to` (YYYY-MM-DD, inclusive), rows before `from` are folded
 * into the period's opening balance.
 */
export const buildPassbook = ({ openingBalance = 0, openingDate = null, entries = [], from = null, to = null }) => {
  const delta = (entry) => (isDebit(entry) ? 1 : -1) * toPaise(entry.amount);
  const sorted = sortEntries(entries).filter((entry) => !to || dateKey(entry.date) <= to);
  const openingPaise = toPaise(openingBalance);
  const openingKey = openingDate ? dateKey(openingDate) : null;

  // The account's opening balance is dated. When that date falls inside the
  // period it is listed as a row on its date; the period opening is then only
  // what came before `from` (zero for a new account).
  const openingInPeriod = Boolean(from && openingKey && openingPaise !== 0 && openingKey >= from);
  const openingRow =
    openingInPeriod && (!to || openingKey <= to)
      ? { id: OPENING_ID, type: "opening", direction: openingPaise > 0 ? "plus" : "minus", date: openingKey, amount: toRupees(Math.abs(openingPaise)) }
      : null;

  let running = sorted
    .filter((entry) => from && dateKey(entry.date) < from)
    .reduce((sum, entry) => sum + delta(entry), openingInPeriod ? 0 : openingPaise);
  const opening = running;

  const inPeriod = sorted.filter((entry) => !from || dateKey(entry.date) >= from);

  if (openingRow) {
    // Before the other entries of the same day.
    const at = inPeriod.findIndex((entry) => dateKey(entry.date) >= openingKey);
    inPeriod.splice(at === -1 ? inPeriod.length : at, 0, openingRow);
  }

  const rows = inPeriod.map((entry) => {
    const isOpeningRow = entry === openingRow;
    const change = isOpeningRow ? openingPaise : delta(entry);
    running += change;
    const amount = toRupees(Math.abs(isOpeningRow ? openingPaise : toPaise(entry.amount)));
    const debit = change > 0;

    return {
      ...entry,
      debit: debit ? amount : 0,
      credit: debit ? 0 : amount,
      balance: toRupees(running),
    };
  });

  return {
    opening: { date: from || openingDate, balance: toRupees(opening) },
    rows,
    closing: toRupees(running),
  };
};

/**
 * Bill-wise allocation.
 * 1. A payment with `allocatedTo` settles those bills first (in the listed
 *    order, never more than each bill's remaining due).
 * 2. Every remaining credit settles the oldest bills first (opening balance,
 *    then by date, then bill number).
 * 3. Credit left over is an advance.
 *
 * @param {{ openingBalance?: number, openingDate?: string|null, entries: LedgerEntry[], asOf?: Date|string }} input
 * @returns {{ bills: Array<{ id, kind: "opening"|"supply"|"adjust", billId: string|null, billNumber: string|null,
 *   date: string|null, billAmount: number, paidAmount: number, dueAmount: number,
 *   status: "paid"|"partly"|"due", daysOutstanding: number|null }>,
 *   totalDue: number, advance: number, balance: number }}
 */
export const allocate = ({ openingBalance = 0, openingDate = null, entries = [], asOf = new Date() }) => {
  const sorted = sortEntries(entries);

  // Debits become "bills".
  const bills = [];

  if (toPaise(openingBalance) > 0) {
    bills.push({ id: OPENING_ID, kind: "opening", billId: null, billNumber: null, date: openingDate, amount: toPaise(openingBalance), paid: 0 });
  }

  // A negative opening balance is an advance the hotel already has.
  let pool = toPaise(openingBalance) < 0 ? -toPaise(openingBalance) : 0;

  sorted.filter(isDebit).forEach((entry) => {
    bills.push({
      id: entry.billId || entry.id,
      kind: entry.type === "supply" ? "supply" : "adjust",
      billId: entry.billId || null,
      billNumber: entry.billNumber || null,
      date: dateKey(entry.date) || null,
      amount: toPaise(entry.amount),
      paid: 0,
    });
  });

  // Oldest first: opening, then date, then bill number.
  const order = (bill) => (bill.kind === "opening" ? "0000-00-00" : bill.date || "9999-99-99");
  bills.sort(
    (a, b) =>
      order(a).localeCompare(order(b)) ||
      String(a.billNumber || "~").localeCompare(String(b.billNumber || "~"), undefined, { numeric: true }) ||
      String(a.id).localeCompare(String(b.id)),
  );

  const byId = new Map(bills.map((bill) => [bill.id, bill]));
  const remaining = (bill) => bill.amount - bill.paid;

  // 1. Manual allocations.
  sorted.filter(isCredit).forEach((entry) => {
    let left = toPaise(entry.amount);

    (entry.type === "payment" ? entry.allocatedTo || [] : []).forEach((billId) => {
      const bill = byId.get(billId);

      if (!bill || left <= 0) {
        return;
      }

      const take = Math.min(left, remaining(bill));
      bill.paid += take;
      left -= take;
    });

    pool += left;
  });

  // 2. FIFO for everything else.
  bills.forEach((bill) => {
    const take = Math.min(pool, remaining(bill));
    bill.paid += take;
    pool -= take;
  });

  const now = new Date(asOf).getTime();
  const result = bills.map((bill) => {
    const due = remaining(bill);
    const status = due <= 0 ? "paid" : bill.paid > 0 ? "partly" : "due";
    // Whole days counted on India (IST) calendar dates.
    const start = bill.date ? istDayStart(dateKey(bill.date)).getTime() : null;

    return {
      id: bill.id,
      kind: bill.kind,
      billId: bill.billId,
      billNumber: bill.billNumber,
      date: bill.date,
      billAmount: toRupees(bill.amount),
      paidAmount: toRupees(bill.paid),
      dueAmount: toRupees(due),
      status,
      daysOutstanding: due > 0 && start !== null ? Math.max(0, Math.floor((now - start) / dayMs)) : null,
    };
  });

  const totalDue = result.reduce((sum, bill) => sum + toPaise(bill.dueAmount), 0);

  return {
    bills: result,
    totalDue: toRupees(totalDue),
    advance: toRupees(pool),
    balance: toRupees(totalDue - pool),
  };
};

/** Days the oldest unpaid bill has been outstanding (null when nothing is due). */
export const oldestDueDays = (allocation) =>
  allocation.bills.reduce(
    (max, bill) => (bill.daysOutstanding !== null && (max === null || bill.daysOutstanding > max) ? bill.daysOutstanding : max),
    null,
  );
