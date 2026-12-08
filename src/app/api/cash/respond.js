import { NextResponse } from "next/server";

// The cash_handovers table comes from supabase/migrations/0003_cash_handovers.sql.
const isMissingTable = (error) =>
  /cash_handovers/.test(String(error?.message || "")) &&
  /(does not exist|could not find|schema cache)/i.test(String(error?.message || ""));

export const fail = (error, status = 500) =>
  NextResponse.json(
    {
      success: false,
      message: isMissingTable(error)
        ? "Cash in hand needs a one-time database update (migration 0003_cash_handovers.sql)"
        : error?.message || "Internal Server Error",
    },
    { status },
  );

export const ok = (data, status = 200) => NextResponse.json({ success: true, data }, { status });
