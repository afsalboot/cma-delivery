import { NextResponse } from "next/server";

import { deletePaymentService } from "@/server/services/paymentService";

// Delete one payment entry saved by mistake (e.g. the same money twice).
export const DELETE = async (_, context) => {
  try {
    const { id } = await context.params;

    return NextResponse.json({ success: true, data: await deletePaymentService(id) });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  }
};
