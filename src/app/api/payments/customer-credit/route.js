import { NextResponse } from "next/server";

import {
  addCustomerCreditService,
} from "@/server/services/paymentService";
import { onceForRequest } from "@/server/lib/clientRequest";

export const POST = async (
  request
) => {
  try {
    const {
      deliveryId,
      paidAmount,
      method,
      roundedTotalAmount,
      requestId,
    } = await request.json();

    if (
      !deliveryId ||
      !paidAmount ||
      !method
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "deliveryId, paidAmount and method are required",
        },
        {
          status: 400,
        }
      );
    }

    const result =
      await onceForRequest(requestId, deliveryId, () =>
        addCustomerCreditService({
          deliveryId,
          paidAmount,
          method,
          roundedTotalAmount,
        }),
      );

    return NextResponse.json(
      {
        success: true,
        data: result,
      },
      {
        status: 200,
      }
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error.message,
      },
      {
        status: 500,
      }
    );
  }
};
