import { NextResponse } from "next/server";

import {
  receivePaymentService,
  customerCreditService,
} from "@/server/services/paymentService";

import { deliveries } from "@/server/db";
import { onceForRequest } from "@/server/lib/clientRequest";

export const POST = async (request) => {
  try {
    const body = await request.json();

    const payment = await onceForRequest(body.requestId, body.deliveryId, async () => {
      if (body.method === "CUSTOMER_CREDIT") {
        const delivery = await deliveries.findById(body.deliveryId);

        if (!delivery) {
          throw new Error("This order was deleted. Pull down to refresh.");
        }

        return customerCreditService({
          customerId: delivery.customer,
          deliveryId: body.deliveryId,
          amount: body.amount,
          roundedTotalAmount: body.roundedTotalAmount,
        });
      } else {
        return receivePaymentService(
          body
        );
      }
    });

    return NextResponse.json(
      {
        success: true,
        data: payment,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(
      "PAYMENT API ERROR:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message: error.message,
      },
      { status: 500 }
    );
  }
};
