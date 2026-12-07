import { NextResponse } from "next/server";
import { db, unwrap } from "@/server/lib/supabase";
import { ilikeAny, toCustomer } from "@/server/db";

export async function GET(request) {
  try {
    const search =
      request.nextUrl.searchParams.get("q") || "";

    let query = db().from("customers").select("*");

    if (search) {
      query = query.or(ilikeAny(["name", "phone"], search));
    }

    const customers = unwrap(
      await query.order("created_at", { ascending: false }).limit(10),
    ).map(toCustomer);

    return NextResponse.json({
      success: true,
      data: customers,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error.message,
      },
      { status: 500 }
    );
  }
}