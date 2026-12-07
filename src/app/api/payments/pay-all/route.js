import { NextResponse } from "next/server";

import { payAllService } from "@/server/services/paymentService";

// One payment for several open orders of one customer (oldest first).
export const POST = async (request) => {
  try {
    const body = await request.json();
    const result = await payAllService(body);

    return NextResponse.json({ success: true, data: result }, { status: 200 });
  } catch (error) {
    console.error("PAY ALL API ERROR:", error);

    return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  }
};
