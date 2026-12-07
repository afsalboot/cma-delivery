import { NextResponse } from "next/server";

import { massPayService } from "@/server/services/paymentService";

// Marks many selected orders (any customers) fully paid by Cash or GPay.
export const POST = async (request) => {
  try {
    const result = await massPayService(await request.json());

    return NextResponse.json({ success: true, data: result }, { status: 200 });
  } catch (error) {
    console.error("MASS PAY API ERROR:", error);

    return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  }
};
