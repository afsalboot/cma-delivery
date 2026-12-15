import { db, selectAll, unwrap } from "../lib/supabase";

// Data access for the hotels module (tables from migration 0004_hotels.sql).
// Rows are mapped to camelCase objects; numeric columns become numbers.

const num = (value) => Number(value || 0);

export const toHotel = (row) =>
  row && {
    _id: row.id,
    name: row.name,
    phone: row.phone || "",
    place: row.place || "",
    paymentMode: row.payment_mode,
    openingBalance: num(row.opening_balance),
    openingBalanceDate: row.opening_balance_date,
    notes: row.notes || "",
    billPrefix: row.bill_prefix || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

const hotelToRow = (hotel) => {
  const row = {};
  const map = {
    name: "name",
    phone: "phone",
    place: "place",
    paymentMode: "payment_mode",
    openingBalance: "opening_balance",
    openingBalanceDate: "opening_balance_date",
    notes: "notes",
    billPrefix: "bill_prefix",
  };

  Object.entries(map).forEach(([key, column]) => {
    if (hotel[key] !== undefined) {
      row[column] = hotel[key];
    }
  });

  return row;
};

export const toBill = (row) =>
  row && {
    _id: row.id,
    hotelId: row.hotel_id,
    billNumber: row.bill_number,
    date: row.date,
    items: row.items || [],
    amount: num(row.amount),
    note: row.note || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

export const toEntry = (row) =>
  row && {
    _id: row.id,
    id: row.id,
    hotelId: row.hotel_id,
    date: row.date,
    type: row.type,
    amount: num(row.amount),
    direction: row.direction || null,
    billId: row.bill_id || null,
    billNumber: row.hotel_bills?.bill_number || null,
    mode: row.mode || null,
    allocatedTo: row.allocated_to || [],
    source: row.source,
    note: row.note || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

const ENTRY_COLUMNS = "*, hotel_bills(bill_number)";

export const hotels = {
  async list() {
    const rows = await selectAll(() => db().from("hotels").select("*").order("name"));
    return rows.map(toHotel);
  },

  async get(id) {
    return toHotel(unwrap(await db().from("hotels").select("*").eq("id", id).maybeSingle()));
  },

  async create(hotel) {
    const rows = unwrap(await db().from("hotels").insert(hotelToRow(hotel)).select("*"));
    return toHotel(rows[0]);
  },

  async update(id, patch) {
    const rows = unwrap(await db().from("hotels").update(hotelToRow(patch)).eq("id", id).select("*"));
    return toHotel(rows[0]);
  },

  async remove(id) {
    const rows = unwrap(await db().from("hotels").delete().eq("id", id).select("*"));
    return toHotel(rows[0]);
  },
};

// Each hotel's own bill series (migration 0009): prefix + count.
export const hotelNumbering = {
  state: async (hotelId) => unwrap(await db().rpc("hotel_numbering_state", { p_hotel: hotelId })),
  setNext: async (hotelId, next) => unwrap(await db().rpc("save_hotel_bill_next", { p_hotel: hotelId, p_next: next })),
};

export const hotelBills = {
  async listByHotel(hotelId) {
    const rows = await selectAll(() =>
      db().from("hotel_bills").select("*").eq("hotel_id", hotelId).order("date", { ascending: false }).order("bill_number", { ascending: false }),
    );
    return rows.map(toBill);
  },

  /** Bills dated on or after an IST day key (Home: kg sold this month). */
  async listSince(dateKey) {
    const rows = await selectAll(() =>
      db().from("hotel_bills").select("id, hotel_id, date, items, amount").gte("date", dateKey).order("date").order("id"),
    );
    return rows.map(toBill);
  },

  async get(id) {
    return toBill(unwrap(await db().from("hotel_bills").select("*").eq("id", id).maybeSingle()));
  },

  /** Bill + supply entry (+ daily-hotel payment) in one transaction. */
  async save(bill, payment = null) {
    const row = unwrap(
      await db().rpc("save_hotel_bill", {
        p_bill: {
          id: bill.id || null,
          hotel_id: bill.hotelId,
          date: bill.date,
          items: bill.items || [],
          amount: bill.amount,
          note: bill.note || "",
        },
        p_payment: payment,
      }),
    );
    return toBill(row);
  },

  /** Deleting a bill also deletes its supply entry and bill-form payment (FK cascade). */
  async remove(id) {
    const rows = unwrap(await db().from("hotel_bills").delete().eq("id", id).select("*"));
    return toBill(rows[0]);
  },
};

export const hotelLedger = {
  async listByHotel(hotelId) {
    const rows = await selectAll(() =>
      db()
        .from("hotel_ledger")
        .select(ENTRY_COLUMNS)
        .eq("hotel_id", hotelId)
        .order("date")
        .order("created_at")
        .order("id"),
    );
    return rows.map(toEntry);
  },

  async listAll() {
    const rows = await selectAll(() =>
      db()
        .from("hotel_ledger")
        .select("id, hotel_id, date, type, amount, direction, bill_id, allocated_to, source, created_at, hotel_bills(bill_number)")
        .order("date")
        .order("created_at")
        .order("id"),
    );
    return rows.map(toEntry);
  },

  async get(id) {
    return toEntry(unwrap(await db().from("hotel_ledger").select(ENTRY_COLUMNS).eq("id", id).maybeSingle()));
  },

  async create(entry) {
    const rows = unwrap(
      await db()
        .from("hotel_ledger")
        .insert({
          id: entry.id || undefined,
          hotel_id: entry.hotelId,
          date: entry.date,
          type: entry.type,
          amount: entry.amount,
          direction: entry.direction || null,
          mode: entry.mode || null,
          allocated_to: entry.allocatedTo || [],
          source: "manual",
          note: entry.note || "",
        })
        .select(ENTRY_COLUMNS),
    );
    return toEntry(rows[0]);
  },

  async update(id, patch) {
    const row = {};
    if (patch.date !== undefined) row.date = patch.date;
    if (patch.amount !== undefined) row.amount = patch.amount;
    if (patch.direction !== undefined) row.direction = patch.direction;
    if (patch.mode !== undefined) row.mode = patch.mode;
    if (patch.allocatedTo !== undefined) row.allocated_to = patch.allocatedTo;
    if (patch.note !== undefined) row.note = patch.note;

    const rows = unwrap(await db().from("hotel_ledger").update(row).eq("id", id).select(ENTRY_COLUMNS));
    return toEntry(rows[0]);
  },

  async remove(id) {
    const rows = unwrap(await db().from("hotel_ledger").delete().eq("id", id).select("*"));
    return toEntry(rows[0]);
  },
};
