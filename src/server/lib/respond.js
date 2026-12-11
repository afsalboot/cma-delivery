import { NextResponse } from "next/server";

// JSON helpers for route handlers. A missing table (migration not run yet)
// gets a clear message instead of a raw database error.

const MIGRATIONS = [
  { tables: /hotel(s|_bills|_ledger)|save_hotel_bill|next_hotel_bill_number/, file: "0004_hotels.sql", feature: "Hotels" },
  { tables: /cash_handovers/, file: "0003_cash_handovers.sql", feature: "Cash in hand" },
  { tables: /hotel_numbering_state|save_hotel_bill_next|bill_prefix/, file: "0009_hotel_bill_series.sql", feature: "Hotel bill series" },
  { tables: /numbering|app_settings|next_document_number/, file: "0008_bill_numbering.sql", feature: "Bill number settings" },
];

const missingMigration = (message) => {
  if (!/(does not exist|could not find|schema cache)/i.test(message)) {
    return null;
  }

  return MIGRATIONS.find((migration) => migration.tables.test(message)) || null;
};

export const ok = (data, status = 200) => NextResponse.json({ success: true, data }, { status });

export const fail = (error, fallbackStatus = 500) => {
  const message = String(error?.message || "Internal Server Error");
  const migration = missingMigration(message);

  return NextResponse.json(
    {
      success: false,
      message: migration
        ? `${migration.feature} isn't set up on the server yet. Ask the app maker to finish setup (${migration.file}).`
        : message,
    },
    { status: migration ? 503 : error?.status || fallbackStatus },
  );
};
