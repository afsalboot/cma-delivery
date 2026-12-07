import { NextResponse } from "next/server";

import { takeDeliveryBoyPayoutService } from "@/server/services/reportService";

export const POST = async (request) => {
  try {
    const body = await request.json().catch(() => ({}));
    // `amount` is optional: omit it to pay everything, send it for a partial payout.
    const result = await takeDeliveryBoyPayoutService({
      amount: body.amount,
    });

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error?.message || "Internal Server Error",
      },
      {
        status: 500,
      },
    );
  }
};
