// One-off MongoDB -> Supabase migration.
//
//   node --env-file=.env.local scripts/migrate-mongo-to-supabase.mjs export
//     Dumps every MongoDB collection to backups/mongo-export-<timestamp>.json
//
//   node --env-file=.env.local scripts/migrate-mongo-to-supabase.mjs import <file>
//     Loads that backup into Supabase (idempotent upserts, ids preserved) and
//     verifies row counts.

import fs from "node:fs";
import path from "node:path";

const [mode, fileArg] = process.argv.slice(2);

const plain = (value) => {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();
  if (value?._bsontype === "ObjectId" || value?._bsontype === "ObjectID") {
    return value.toHexString();
  }
  if (value?._bsontype === "Decimal128") return Number(value.toString());
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [key, plain(inner)]),
    );
  }
  return value;
};

const exportMongo = async () => {
  const { default: mongoose } = await import("mongoose");

  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set");

  await mongoose.connect(process.env.MONGODB_URI);
  const database = mongoose.connection.db;
  const collections = await database.listCollections().toArray();
  const dump = { exportedAt: new Date().toISOString(), database: database.databaseName, collections: {} };

  for (const { name } of collections) {
    if (name.startsWith("system.")) continue;
    const docs = await database.collection(name).find({}).toArray();
    dump.collections[name] = docs.map(plain);
    console.log(`  ${name}: ${docs.length} documents`);
  }

  await mongoose.disconnect();

  fs.mkdirSync("backups", { recursive: true });
  const file = path.join(
    "backups",
    `mongo-export-${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
  );
  fs.writeFileSync(file, JSON.stringify(dump, null, 2));
  console.log(`\nBackup written to ${file}`);
};

const num = (value, fallback = 0) =>
  value === null || value === undefined || Number.isNaN(Number(value))
    ? fallback
    : Number(value);

const date = (value) => (value ? new Date(value).toISOString() : null);

const normalize = (value) =>
  String(value || "").trim().toLowerCase().replace(/\s+/g, " ");

const importSupabase = async (file) => {
  const { createClient } = await import("@supabase/supabase-js");
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!process.env.SUPABASE_URL || !key) {
    throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set");
  }
  if (!file) throw new Error("Pass the backup file to import");

  const supabase = createClient(process.env.SUPABASE_URL, key, {
    auth: { persistSession: false },
  });
  const { collections } = JSON.parse(fs.readFileSync(file, "utf8"));
  const now = new Date().toISOString();
  const problems = [];

  // Customers
  const seenPhones = new Set();
  const customers = (collections.customers || []).map((doc) => {
    let phone = String(doc.phone || "").trim() || null;

    if (phone && seenPhones.has(phone)) {
      problems.push(`customer ${doc._id}: duplicate phone ${phone} cleared`);
      phone = null;
    }
    if (phone) seenPhones.add(phone);

    return {
      id: doc._id,
      name: String(doc.name || "").trim() || "Unknown",
      normalized_name: doc.normalizedName ?? normalize(doc.name),
      phone,
      place: doc.place || "",
      normalized_place: doc.normalizedPlace ?? normalize(doc.place),
      total_credit: Math.max(0, num(doc.totalCredit)),
      customer_credit_balance: Math.max(0, num(doc.customerCreditBalance)),
      total_orders: Math.trunc(num(doc.totalOrders)),
      total_spent: num(doc.totalSpent),
      last_order_date: date(doc.lastOrderDate),
      created_at: date(doc.createdAt) || now,
      updated_at: date(doc.updatedAt) || date(doc.createdAt) || now,
    };
  });
  const customerIds = new Set(customers.map((row) => row.id));

  // Deliveries
  const deliveries = [];
  for (const doc of collections.deliveries || []) {
    if (!customerIds.has(doc.customer)) {
      problems.push(`delivery ${doc._id} (${doc.invoiceNumber}): customer ${doc.customer} missing, skipped`);
      continue;
    }
    deliveries.push({
      id: doc._id,
      invoice_number: doc.invoiceNumber,
      customer_id: doc.customer,
      delivery_date: date(doc.deliveryDate) || date(doc.createdAt) || now,
      place: doc.place || "",
      items: (doc.items || []).map(({ _id, ...item }) => item),
      total_amount: num(doc.totalAmount),
      paid_amount: num(doc.paidAmount),
      credit_amount: num(doc.creditAmount),
      customer_credit: num(doc.customerCredit),
      change_given: num(doc.changeGiven),
      delivery_boy_payout_amount: num(doc.deliveryBoyPayoutAmount, 10),
      delivery_boy_payout_paid: Boolean(doc.deliveryBoyPayoutPaid),
      delivery_boy_payout_paid_at: date(doc.deliveryBoyPayoutPaidAt),
      payment_method: doc.paymentMethod || null,
      payment_status: doc.paymentStatus || "PENDING",
      notes: doc.notes || "",
      created_at: date(doc.createdAt) || now,
      updated_at: date(doc.updatedAt) || date(doc.createdAt) || now,
    });
  }
  const deliveryIds = new Set(deliveries.map((row) => row.id));

  // Transactions
  const transactions = [];
  for (const doc of collections.transactions || []) {
    if (!deliveryIds.has(doc.delivery) || !customerIds.has(doc.customer)) {
      problems.push(`transaction ${doc._id}: delivery/customer missing, skipped`);
      continue;
    }
    transactions.push({
      id: doc._id,
      delivery_id: doc.delivery,
      customer_id: doc.customer,
      amount: num(doc.amount),
      type: doc.type,
      method: doc.method,
      notes: doc.notes || "",
      created_at: date(doc.createdAt) || now,
      updated_at: date(doc.updatedAt) || date(doc.createdAt) || now,
    });
  }

  const counters = (collections.counters || []).map((doc) => ({
    id: String(doc._id),
    sequence: Math.trunc(num(doc.sequence)),
  }));

  const upsert = async (table, rows) => {
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await supabase
        .from(table)
        .upsert(rows.slice(i, i + 500), { onConflict: "id" });
      if (error) throw new Error(`${table}: ${error.message}`);
    }
  };

  await upsert("customers", customers);
  await upsert("deliveries", deliveries);
  await upsert("transactions", transactions);
  await upsert("counters", counters);

  console.log("Verification (source -> imported -> in Supabase):");
  let ok = true;
  for (const [table, source, imported] of [
    ["customers", collections.customers, customers],
    ["deliveries", collections.deliveries, deliveries],
    ["transactions", collections.transactions, transactions],
    ["counters", collections.counters, counters],
  ]) {
    const { count, error } = await supabase
      .from(table)
      .select("*", { count: "exact", head: true });
    if (error) throw new Error(`${table}: ${error.message}`);
    const sourceCount = (source || []).length;
    const match = count === imported.length && imported.length === sourceCount;
    ok &&= match;
    console.log(`  ${match ? "OK  " : "DIFF"} ${table}: ${sourceCount} -> ${imported.length} -> ${count}`);
  }

  if (problems.length > 0) {
    console.log(`\n${problems.length} issue(s):`);
    problems.forEach((problem) => console.log(`  - ${problem}`));
  }

  console.log(ok ? "\nMigration verified." : "\nCounts differ - review the issues above.");
  if (!ok) process.exitCode = 1;
};

if (mode === "export") {
  await exportMongo();
} else if (mode === "import") {
  await importSupabase(fileArg);
} else {
  console.log("Usage: migrate-mongo-to-supabase.mjs export | import <backup.json>");
  process.exitCode = 1;
}
