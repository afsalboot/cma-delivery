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
      cashAmount,
      gpayAmount,
      changeGiven,
      roundedTotalAmount,
      oldDueAmount,
      oldDueFor,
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
            "Enter the amount and how they paid.",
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
          cashAmount,
          gpayAmount,
          changeGiven,
          roundedTotalAmount,
          oldDueAmount,
          oldDueFor,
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
