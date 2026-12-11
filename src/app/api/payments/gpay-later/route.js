import { NextResponse } from "next/server";

import { markGpayLaterService } from "@/server/services/paymentService";
import { onceForRequest } from "@/server/lib/clientRequest";

export const POST = async (request) => {
  try {
    const { deliveryId, roundedTotalAmount, requestId, phone } = await request.json();

    if (!deliveryId) {
      return NextResponse.json(
        {
          success: false,
          message: "Choose the order first.",
        },
        {
          status: 400,
        },
      );
    }

    const delivery = await onceForRequest(requestId, deliveryId, () => markGpayLaterService(deliveryId, roundedTotalAmount, phone));

    return NextResponse.json(
      {
        success: true,
        data: delivery,
      },
      {
        status: 200,
      },
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error.message,
      },
      {
        status: 500,
      },
    );
  }
};
