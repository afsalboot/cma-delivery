import { allocate, buildPassbook, computeBalance, oldestDueDays } from "../../lib/ledger/allocate";
import { hotelBills, hotelLedger, hotelNumbering, hotels } from "../db/hotels";

// Hotels module business rules. The ledger is the only source of money truth;
// every total here is computed from ledger entries on the server.

const MODES = new Set(["daily", "credit"]);
const ENTRY_TYPES = new Set(["payment", "food", "adjust"]);
const PAY_MODES = new Set(["cash", "upi"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export class HotelError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const money = (value, label = "Amount") => {
  const amount = Math.round(Number(value) * 100) / 100;

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new HotelError(`${label} must be more than ₹0.`);
  }

  return amount;
};

const isoDate = (value, label = "Date") => {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }

  if (!DATE_RE.test(String(value))) {
    throw new HotelError(`${label}: choose a valid date.`);
  }

  return String(value);
};

const requireHotel = async (id) => {
  const hotel = await hotels.get(id);

  if (!hotel) {
    throw new HotelError("This hotel was deleted. Go back and refresh.", 404);
  }

  return hotel;
};

const accountOf = (hotel, entries, asOf) => ({
  openingBalance: hotel.openingBalance,
  openingDate: hotel.openingBalanceDate,
  entries,
  asOf,
});

// Hotels -----------------------------------------------------------------------

const cleanHotel = (input, { partial = false } = {}) => {
  const hotel = {};

  if (!partial || input.name !== undefined) {
    const name = String(input.name || "").trim();
    if (!name) {
      throw new HotelError("Enter the hotel name.");
    }
    hotel.name = name.slice(0, 120);
  }

  if (input.phone !== undefined) hotel.phone = String(input.phone || "").replace(/[^\d+]/g, "") || null;
  if (input.place !== undefined) hotel.place = String(input.place || "").trim().slice(0, 120);
  if (input.notes !== undefined) hotel.notes = String(input.notes || "").slice(0, 500);

  if (!partial || input.paymentMode !== undefined) {
    const mode = input.paymentMode || "credit";
    if (!MODES.has(mode)) {
      throw new HotelError("Choose Pays daily or Pays later.");
    }
    hotel.paymentMode = mode;
  }

  if (input.openingBalance !== undefined) {
    const value = Math.round(Number(input.openingBalance || 0) * 100) / 100;
    if (!Number.isFinite(value)) {
      throw new HotelError("Earlier due must be a number.");
    }
    hotel.openingBalance = value;
  }

  const date = isoDate(input.openingBalanceDate, "Earlier due date");
  if (date) hotel.openingBalanceDate = date;

  // Own bill series: empty prefix keeps the current one (a new hotel gets
  // one from its name, e.g. RNF- for Rice N Fish).
  const prefix = String(input.billPrefix ?? "").trim().toUpperCase();
  if (prefix) {
    if (!BILL_PREFIX.test(prefix)) {
      throw new HotelError("Bill prefix: up to 12 letters, numbers, - / or _.");
    }
    hotel.billPrefix = prefix;
  }

  return hotel;
};

const BILL_PREFIX = /^[A-Z0-9/_-]{1,12}$/;

const cleanNext = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const next = Number(value);
  if (!Number.isInteger(next) || next < 1 || next > 999999999) {
    throw new HotelError("Next bill number must be a whole number from 1.");
  }
  return next;
};

// Two hotels can't share a prefix, or their bill numbers would clash.
const checkPrefixFree = async (prefix, id = null) => {
  if (!prefix) return;
  const all = await hotels.list();
  const other = all.find((hotel) => hotel._id !== id && hotel.billPrefix.toUpperCase() === prefix);
  if (other) {
    throw new HotelError(`${other.name} already uses the bill prefix ${prefix}. Choose another.`, 409);
  }
};

const saveHotel = async (write) => {
  try {
    return await write();
  } catch (error) {
    if (/hotels_bill_prefix_key/.test(error.message)) {
      throw new HotelError("Another hotel already uses that bill prefix. Choose another.", 409);
    }
    throw error;
  }
};

/** The hotel's own series (prefix, next number, shared rules); null before migration 0009. */
const numberingOf = async (id) => {
  try {
    return await hotelNumbering.state(id);
  } catch {
    return null;
  }
};

export const createHotelService = async (input) => {
  const hotel = cleanHotel(input);
  const next = cleanNext(input.billNext);
  await checkPrefixFree(hotel.billPrefix);
  const created = await saveHotel(() => hotels.create(hotel));
  if (next) await hotelNumbering.setNext(created._id, next);
  return created;
};

// Switching daily <-> credit only changes the workflow; history is untouched.
// A new prefix or next number only changes bills made from now on.
export const updateHotelService = async (id, input) => {
  await requireHotel(id);
  const hotel = cleanHotel(input, { partial: true });
  const next = cleanNext(input.billNext);
  await checkPrefixFree(hotel.billPrefix, id);
  const updated = await saveHotel(() => hotels.update(id, hotel));
  if (next) await hotelNumbering.setNext(id, next);
  return updated;
};

export const deleteHotelService = async (id) => {
  await requireHotel(id);
  return hotels.remove(id);
};

/** All hotels with pending, oldest due age; plus totals. */
export const getHotelsSummaryService = async ({ asOf = new Date() } = {}) => {
  const [list, entries] = await Promise.all([hotels.list(), hotelLedger.listAll()]);
  const byHotel = new Map(list.map((hotel) => [hotel._id, []]));

  entries.forEach((entry) => byHotel.get(entry.hotelId)?.push(entry));

  const rows = list
    .map((hotel) => {
      const result = allocate(accountOf(hotel, byHotel.get(hotel._id), asOf));
      const lastEntry = byHotel.get(hotel._id).at(-1);
      const lastSupply = byHotel.get(hotel._id).findLast((entry) => entry.type === "supply");

      return {
        ...hotel,
        pending: result.balance,
        due: result.totalDue,
        advance: result.advance,
        oldestDueDays: oldestDueDays(result),
        unpaidBills: result.bills.filter((bill) => bill.dueAmount > 0).length,
        lastActivity: lastEntry?.date || hotel.openingBalanceDate,
        lastBill: lastSupply ? { date: lastSupply.date, amount: Number(lastSupply.amount || 0) } : null,
      };
    })
    .sort((a, b) => b.pending - a.pending || a.name.localeCompare(b.name));

  const withDues = rows.filter((row) => row.pending > 0);
  const known = new Set(list.map((hotel) => hotel._id));
  const sumOf = (type) =>
    Math.round(
      entries
        .filter((entry) => entry.type === type && known.has(entry.hotelId))
        .reduce((sum, entry) => sum + Number(entry.amount || 0) * 100, 0),
    ) / 100;

  return {
    hotels: rows,
    totals: {
      // All time: chicken given (supply bills) and money received.
      supplied: sumOf("supply"),
      received: sumOf("payment"),
      pending: Math.round(withDues.reduce((sum, row) => sum + row.pending * 100, 0)) / 100,
      hotelsWithDues: withDues.length,
      advance: Math.round(rows.reduce((sum, row) => sum + row.advance * 100, 0)) / 100,
      overdue15: rows.filter((row) => (row.oldestDueDays ?? 0) > 15).length,
    },
  };
};

/** One hotel: bills, allocation, passbook for a date range. */
export const getHotelDetailService = async (id, { from, to, asOf = new Date() } = {}) => {
  const found = await requireHotel(id);
  const [entries, bills, billNumbering] = await Promise.all([hotelLedger.listByHotel(id), hotelBills.listByHotel(id), numberingOf(id)]);
  const hotel = { ...found, billNumbering };
  const account = accountOf(hotel, entries, asOf);
  const allocation = allocate(account);
  const billsById = new Map(bills.map((bill) => [bill._id, bill]));

  return {
    hotel,
    balance: computeBalance(account),
    allocation: {
      ...allocation,
      bills: allocation.bills.map((row) => ({ ...row, bill: row.billId ? billsById.get(row.billId) || null : null })),
    },
    passbook: buildPassbook({ ...account, from: isoDate(from, "From") || null, to: isoDate(to, "To") || null }),
    bills,
    entries,
  };
};

// Supply bills -------------------------------------------------------------------

/**
 * Create or edit a supply bill. Daily hotels may include the payment taken on
 * delivery ({ amount, mode }); credit hotels never do (pass undefined).
 */
export const saveHotelBillService = async (input) => {
  const existing = input.id ? await hotelBills.get(input.id) : null;
  const hotel = await requireHotel(existing?.hotelId || input.hotelId);
  const amount = money(input.amount, "Bill amount");

  let payment = null;

  if (hotel.paymentMode === "daily" && input.payment) {
    const paid = Math.round(Number(input.payment.amount || 0) * 100) / 100;

    if (!Number.isFinite(paid) || paid < 0) {
      throw new HotelError("Paid amount can't be below ₹0.");
    }

    const mode = input.payment.mode || "cash";
    if (!PAY_MODES.has(mode)) {
      throw new HotelError("Choose Cash or UPI.");
    }

    payment = { amount: paid, mode, note: String(input.payment.note || "").slice(0, 200) };
  }

  return hotelBills.save(
    {
      id: input.id || null,
      hotelId: hotel._id,
      date: isoDate(input.date) || new Date().toISOString().slice(0, 10),
      items: Array.isArray(input.items) ? input.items : [],
      amount,
      note: String(input.note || "").slice(0, 200),
    },
    payment,
  );
};

export const getHotelBillService = async (id) => {
  const bill = await hotelBills.get(id);

  if (!bill) {
    throw new HotelError("Bill not found", 404);
  }

  const [hotel, entries] = await Promise.all([hotels.get(bill.hotelId), hotelLedger.listByHotel(bill.hotelId)]);
  const allocation = allocate(accountOf(hotel, entries));
  const status = allocation.bills.find((row) => row.billId === id) || null;
  const billPayment = entries.find((entry) => entry.billId === id && entry.type === "payment" && entry.source === "bill") || null;

  return { bill, hotel, status, billPayment };
};

export const deleteHotelBillService = async (id) => {
  const removed = await hotelBills.remove(id);

  if (!removed) {
    throw new HotelError("Bill not found", 404);
  }

  return removed;
};

// Manual ledger entries (payment / food / adjust) ---------------------------------

const cleanEntry = (input, { partial = false, type } = {}) => {
  const entry = {};

  if (!partial || input.amount !== undefined) entry.amount = money(input.amount);
  const date = isoDate(input.date);
  if (date) entry.date = date;
  else if (!partial) entry.date = new Date().toISOString().slice(0, 10);
  if (input.note !== undefined) entry.note = String(input.note || "").slice(0, 200);

  if (type === "payment") {
    if (!partial || input.mode !== undefined) {
      if (!PAY_MODES.has(input.mode)) throw new HotelError("Choose Cash or UPI.");
      entry.mode = input.mode;
    }
    if (input.allocatedTo !== undefined) {
      entry.allocatedTo = Array.isArray(input.allocatedTo) ? input.allocatedTo.filter(Boolean).map(String) : [];
    }
  }

  if (type === "adjust" && (!partial || input.direction !== undefined)) {
    if (!["plus", "minus"].includes(input.direction)) throw new HotelError("Choose Add to due or Reduce due.");
    entry.direction = input.direction;
  }

  return entry;
};

export const addHotelEntryService = async (input) => {
  if (!ENTRY_TYPES.has(input.type)) {
    throw new HotelError("Choose money received, food taken or correct the due.");
  }

  // The client sends its own id, so a retried save returns the first one.
  if (input.id) {
    const existing = await hotelLedger.get(String(input.id));
    if (existing) {
      return existing;
    }
  }

  const hotel = await requireHotel(input.hotelId);

  return hotelLedger.create({ ...cleanEntry(input, { type: input.type }), id: input.id, hotelId: hotel._id, type: input.type });
};

const requireManualEntry = async (id) => {
  const entry = await hotelLedger.get(id);

  if (!entry) {
    throw new HotelError("This entry was already deleted. Pull down to refresh.", 404);
  }

  if (entry.source !== "manual" || entry.type === "supply") {
    throw new HotelError("This payment was saved with a chicken bill. Open the bill to change it.");
  }

  return entry;
};

export const updateHotelEntryService = async (id, input) => {
  const entry = await requireManualEntry(id);
  return hotelLedger.update(id, cleanEntry(input, { partial: true, type: entry.type }));
};

export const deleteHotelEntryService = async (id) => {
  await requireManualEntry(id);
  return hotelLedger.remove(id);
};

// Reports ------------------------------------------------------------------------

/**
 * Hotel money for a period (YYYY-MM-DD, IST): chicken supplied, money received,
 * food and balance fixes, per hotel and in total; plus what each owes now.
 */
export const getHotelsReportService = async ({ from, to, asOf = new Date() } = {}) => {
  const range = { from: isoDate(from, "From") || null, to: isoDate(to, "To") || null };
  const [list, entries] = await Promise.all([hotels.list(), hotelLedger.listAll()]);
  const byHotel = new Map(list.map((hotel) => [hotel._id, []]));

  entries.forEach((entry) => byHotel.get(entry.hotelId)?.push(entry));

  const cents = (value) => Math.round(Number(value || 0) * 100);
  const rupees = (value) => value / 100;

  const rows = list.map((hotel) => {
    const account = accountOf(hotel, byHotel.get(hotel._id), asOf);
    const passbook = buildPassbook({ ...account, ...range });
    const sums = { supplied: 0, bills: 0, received: 0, payments: 0, food: 0, fixes: 0 };

    passbook.rows.forEach((row) => {
      if (row.type === "supply") {
        sums.supplied += cents(row.debit);
        sums.bills += 1;
      } else if (row.type === "payment") {
        sums.received += cents(row.credit);
        sums.payments += 1;
      } else if (row.type === "food") {
        sums.food += cents(row.credit);
      } else if (row.type === "adjust") {
        sums.fixes += cents(row.debit) - cents(row.credit);
      }
    });

    return {
      _id: hotel._id,
      name: hotel.name,
      place: hotel.place,
      paymentMode: hotel.paymentMode,
      supplied: rupees(sums.supplied),
      bills: sums.bills,
      received: rupees(sums.received),
      payments: sums.payments,
      food: rupees(sums.food),
      fixes: rupees(sums.fixes),
      owesNow: computeBalance(account),
    };
  });

  const total = (key) => Math.round(rows.reduce((sum, row) => sum + row[key] * 100, 0)) / 100;
  const count = (key) => rows.reduce((sum, row) => sum + row[key], 0);

  return {
    range,
    totals: {
      supplied: total("supplied"),
      bills: count("bills"),
      received: total("received"),
      payments: count("payments"),
      food: total("food"),
      fixes: total("fixes"),
      owesNow: Math.round(rows.filter((row) => row.owesNow > 0).reduce((sum, row) => sum + row.owesNow * 100, 0)) / 100,
    },
    hotels: rows
      .filter((row) => row.supplied || row.received || row.food || row.fixes || row.owesNow > 0)
      .sort((a, b) => b.supplied - a.supplied || b.owesNow - a.owesNow || a.name.localeCompare(b.name)),
  };
};
