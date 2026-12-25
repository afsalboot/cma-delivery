import { db, selectAll, unwrap } from "../lib/supabase";

// Row <-> object mapping. API responses keep the shape the frontend was built
// against with Mongoose: `_id`, camelCase fields, ISO date strings, and
// `customer` / `delivery` being either an id string or a joined object.

const toIso = (value) => (value ? new Date(value).toISOString() : value);

const makeMapper = ({ fields, dates = [], refs = {} }) => {
  const fromRow = (row) => {
    if (!row) {
      return null;
    }

    const object = { _id: row.id };

    for (const [key, column] of Object.entries(fields)) {
      const value = row[column];

      object[key] = dates.includes(key) ? toIso(value) : value;
    }

    for (const [key, { column, map }] of Object.entries(refs)) {
      object[key] =
        row[key] && typeof row[key] === "object" ? map(row[key]) : row[column];
    }

    return object;
  };

  const toRow = (object) => {
    const row = {};

    if (object._id !== undefined) {
      row.id = String(object._id);
    }

    for (const [key, column] of Object.entries(fields)) {
      if (object[key] !== undefined) {
        row[column] = object[key];
      }
    }

    for (const [key, { column }] of Object.entries(refs)) {
      const ref = object[key];

      if (ref !== undefined && ref !== null) {
        row[column] = String(typeof ref === "object" ? ref._id : ref);
      }
    }

    return row;
  };

  return { fromRow, toRow };
};

const customerMapper = makeMapper({
  fields: {
    name: "name",
    normalizedName: "normalized_name",
    phone: "phone",
    place: "place",
    normalizedPlace: "normalized_place",
    totalCredit: "total_credit",
    customerCreditBalance: "customer_credit_balance",
    totalOrders: "total_orders",
    totalSpent: "total_spent",
    lastOrderDate: "last_order_date",
    gpayNamesText: "gpay_names",
    createdAt: "created_at",
    updatedAt: "updated_at",
  },
  dates: ["lastOrderDate", "createdAt", "updatedAt"],
});

// GPay names are stored one per line; the API gives an array.
export const splitGpayNames = (text) =>
  String(text || "")
    .split("\n")
    .map((name) => name.trim())
    .filter(Boolean);

export const joinGpayNames = (names = []) => {
  const seen = new Set();

  return names
    .map((name) => String(name || "").trim().replace(/\s+/g, " ").slice(0, 60))
    .filter((name) => {
      const key = name.toLowerCase();
      if (!name || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 10)
    .join("\n");
};

export const toCustomer = (row) => {
  const customer = customerMapper.fromRow(row);

  if (!customer) {
    return customer;
  }

  // Mongo omitted `phone` entirely when absent.
  if (customer.phone === null) {
    delete customer.phone;
  }

  customer.gpayNames = splitGpayNames(customer.gpayNamesText);
  delete customer.gpayNamesText;

  return customer;
};

const deliveryMapper = makeMapper({
  fields: {
    invoiceNumber: "invoice_number",
    deliveryDate: "delivery_date",
    place: "place",
    items: "items",
    totalAmount: "total_amount",
    paidAmount: "paid_amount",
    creditAmount: "credit_amount",
    customerCredit: "customer_credit",
    changeGiven: "change_given",
    deliveryBoyPayoutAmount: "delivery_boy_payout_amount",
    deliveryBoyPayoutPaid: "delivery_boy_payout_paid",
    deliveryBoyPayoutPaidAt: "delivery_boy_payout_paid_at",
    paymentMethod: "payment_method",
    paymentStatus: "payment_status",
    payLaterVia: "pay_later_via",
    oldDueAmount: "old_due_amount",
    oldDueFor: "old_due_for",
    oldDueAt: "old_due_at",
    notes: "notes",
    createdAt: "created_at",
    updatedAt: "updated_at",
  },
  dates: ["deliveryDate", "deliveryBoyPayoutPaidAt", "oldDueAt", "createdAt", "updatedAt"],
  refs: {
    customer: { column: "customer_id", map: toCustomer },
  },
});

export const toDelivery = deliveryMapper.fromRow;

const transactionMapper = makeMapper({
  fields: {
    amount: "amount",
    type: "type",
    method: "method",
    notes: "notes",
    createdAt: "created_at",
    updatedAt: "updated_at",
  },
  dates: ["createdAt", "updatedAt"],
  refs: {
    customer: { column: "customer_id", map: toCustomer },
    delivery: { column: "delivery_id", map: toDelivery },
  },
});

export const toTransaction = transactionMapper.fromRow;

export const customerToRow = customerMapper.toRow;
export const deliveryToRow = deliveryMapper.toRow;
export const transactionToRow = transactionMapper.toRow;

// Select strings ---------------------------------------------------------------

export const DELIVERY_WITH_CUSTOMER = "*, customer:customers(*)";
export const TRANSACTION_WITH_REFS =
  "*, customer:customers(*), delivery:deliveries(*)";

// Read-only/managed columns are never written back from objects.
const stripManaged = (row) => {
  const { id, created_at, updated_at, ...rest } = row;
  return rest;
};

// Customers --------------------------------------------------------------------

export const customers = {
  async findById(id) {
    const row = unwrap(
      await db().from("customers").select("*").eq("id", id).maybeSingle(),
    );
    return toCustomer(row);
  },

  async findByPhone(phone) {
    const row = unwrap(
      await db().from("customers").select("*").eq("phone", phone).maybeSingle(),
    );
    return toCustomer(row);
  },

  async findByNameAndPlaceWithoutPhone(normalizedName, normalizedPlace) {
    const rows = unwrap(
      await db()
        .from("customers")
        .select("*")
        .eq("normalized_name", normalizedName)
        .eq("normalized_place", normalizedPlace)
        .is("phone", null)
        .order("created_at", { ascending: true })
        .limit(1),
    );
    return toCustomer(rows[0]);
  },

  async list({ ascending = false } = {}) {
    const rows = await selectAll(() =>
      db()
        .from("customers")
        .select("*")
        .order("created_at", { ascending })
        .order("id", { ascending: true }),
    );
    return rows.map(toCustomer);
  },

  async create(customer) {
    const row = unwrap(
      await db()
        .from("customers")
        .insert(customerToRow(customer))
        .select("*")
        .single(),
    );
    return toCustomer(row);
  },

  async update(id, patch) {
    const row = unwrap(
      await db()
        .from("customers")
        .update(stripManaged(customerToRow(patch)))
        .eq("id", id)
        .select("*")
        .maybeSingle(),
    );
    return toCustomer(row);
  },

  async remove(id) {
    unwrap(await db().from("customers").delete().eq("id", id));
  },
};

// Deliveries -------------------------------------------------------------------

// "GPay later" is only a mark on an unpaid order: once the order is paid or
// becomes shop pay later, the mark goes, whichever service changed it.
const deliveryPatchRow = (patch) => {
  const settled = patch.paymentStatus === "PAID" || patch.paymentMethod === "SHOP_CREDIT";
  return stripManaged(deliveryToRow(settled ? { ...patch, payLaterVia: null } : patch));
};

export const deliveries = {
  async findById(id, { withCustomer = false } = {}) {
    const row = unwrap(
      await db()
        .from("deliveries")
        .select(withCustomer ? DELIVERY_WITH_CUSTOMER : "*")
        .eq("id", id)
        .maybeSingle(),
    );
    return toDelivery(row);
  },

  // `filter` receives the query builder and returns it with filters applied.
  async find({
    filter = (query) => query,
    withCustomer = false,
    columns,
    orderBy = "created_at",
    ascending = false,
  } = {}) {
    const rows = await selectAll(() =>
      filter(
        db()
          .from("deliveries")
          .select(columns || (withCustomer ? DELIVERY_WITH_CUSTOMER : "*")),
      )
        .order(orderBy, { ascending })
        .order("id", { ascending: true }),
    );
    return rows.map(toDelivery);
  },

  // Time of the oldest order (null when there are none).
  async firstCreatedAt() {
    const rows = unwrap(
      await db().from("deliveries").select("created_at").order("created_at", { ascending: true }).limit(1),
    );
    return rows[0]?.created_at || null;
  },

  // One page plus the total count of matching rows.
  async findPage({ filter = (query) => query, withCustomer = false, columns, offset = 0, limit = 50 } = {}) {
    const { data, error, count } = await filter(
      db()
        .from("deliveries")
        .select(columns || (withCustomer ? DELIVERY_WITH_CUSTOMER : "*"), { count: "exact" }),
    )
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + limit - 1);

    if (error) {
      throw new Error(error.message);
    }

    return { rows: data.map(toDelivery), total: count || 0 };
  },

  async create(delivery) {
    const row = unwrap(
      await db()
        .from("deliveries")
        .insert(deliveryToRow(delivery))
        .select(DELIVERY_WITH_CUSTOMER)
        .single(),
    );
    return toDelivery(row);
  },

  async update(id, patch) {
    const row = unwrap(
      await db()
        .from("deliveries")
        .update(deliveryPatchRow(patch))
        .eq("id", id)
        .select("*")
        .maybeSingle(),
    );
    return toDelivery(row);
  },

  // Persists the mutable fields of a delivery object (like Mongoose `save`).
  async save(delivery) {
    const { _id, customer, createdAt, updatedAt, invoiceNumber, ...fields } =
      delivery;
    return deliveries.update(_id, fields);
  },

  async updateCustomer(fromCustomerId, toCustomerId) {
    unwrap(
      await db()
        .from("deliveries")
        .update({ customer_id: String(toCustomerId) })
        .eq("customer_id", fromCustomerId),
    );
  },

  // `filter` receives the update builder and must apply at least one filter.
  async updateWhere(patch, filter) {
    const rows = unwrap(
      await filter(
        db().from("deliveries").update(deliveryPatchRow(patch)),
      ).select("id"),
    );
    return rows.length;
  },

  async remove(id) {
    const rows = unwrap(
      await db().from("deliveries").delete().eq("id", id).select("*"),
    );
    return toDelivery(rows[0]);
  },
};

// Transactions -----------------------------------------------------------------

export const transactions = {
  async find({
    filter = (query) => query,
    withRefs = false,
    columns,
    ascending = false,
  } = {}) {
    const rows = await selectAll(() =>
      filter(
        db()
          .from("transactions")
          .select(columns || (withRefs ? TRANSACTION_WITH_REFS : "*")),
      )
        .order("created_at", { ascending })
        .order("id", { ascending: true }),
    );
    return rows.map(toTransaction);
  },

  async create(input) {
    const list = Array.isArray(input) ? input : [input];

    if (list.length === 0) {
      return [];
    }

    const rows = unwrap(
      await db()
        .from("transactions")
        .insert(list.map(transactionToRow))
        .select("*"),
    );
    const created = rows.map(toTransaction);

    return Array.isArray(input) ? created : created[0];
  },

  async update(id, patch) {
    unwrap(
      await db()
        .from("transactions")
        .update(stripManaged(transactionToRow(patch)))
        .eq("id", id),
    );
  },

  // `filter` receives the delete builder and must apply at least one filter.
  async deleteWhere(filter) {
    unwrap(await filter(db().from("transactions").delete()));
  },

  async updateWhere(patch, filter) {
    unwrap(
      await filter(
        db().from("transactions").update(stripManaged(transactionToRow(patch))),
      ),
    );
  },
};

// Cash handovers (cash given to the shop) ---------------------------------------

const toHandover = (row) =>
  row && {
    _id: row.id,
    amount: Number(row.amount || 0),
    notes: row.notes || "",
    createdAt: row.created_at,
  };

export const handovers = {
  async find({ from, to } = {}) {
    let query = db().from("cash_handovers").select("*");

    if (from) {
      query = query.gte("created_at", from);
    }

    if (to) {
      query = query.lt("created_at", to);
    }

    const rows = unwrap(await query.order("created_at", { ascending: false }));
    return rows.map(toHandover);
  },

  async earliest() {
    const rows = unwrap(
      await db().from("cash_handovers").select("created_at").order("created_at", { ascending: true }).limit(1),
    );
    return rows[0]?.created_at || null;
  },

  async create({ amount, notes = "" }) {
    const rows = unwrap(await db().from("cash_handovers").insert({ amount, notes }).select("*"));
    return toHandover(rows[0]);
  },

  async remove(id) {
    const rows = unwrap(await db().from("cash_handovers").delete().eq("id", id).select("*"));
    return toHandover(rows[0]);
  },
};

export const nextInvoiceSequence = async () =>
  Number(unwrap(await db().rpc("next_invoice_sequence")));

// Bill numbers from the rules in Settings (migration 0008). kind: "order" | "hotel".
export const numbering = {
  next: async (kind) => String(unwrap(await db().rpc("next_document_number", { p_kind: kind }))),
  state: async (kind) => unwrap(await db().rpc("numbering_state", { p_kind: kind })),
  save: async (kind, config, next = null) =>
    unwrap(await db().rpc("save_numbering", { p_kind: kind, p_cfg: config, p_next: next })),
};

// Escapes a user search term for use inside a PostgREST `or=(...)` ilike filter.
export const ilikeAny = (columns, term) => {
  const escaped = String(term)
    .replace(/[\\%_]/g, (char) => `\\${char}`)
    .replace(/"/g, '\\"');

  return columns.map((column) => `${column}.ilike."%${escaped}%"`).join(",");
};
