import { NextResponse } from "next/server";

import {
  receivePaymentService,
  customerCreditService,
} from "@/server/services/paymentService";

import { deliveries } from "@/server/db";

export const POST = async (request) => {
  try {
    const body = await request.json();

    let payment;

    if (body.method === "CUSTOMER_CREDIT") {
      const delivery = await deliveries.findById(body.deliveryId);

      if (!delivery) {
        throw new Error("Delivery not found");
      }

      payment = await customerCreditService({
        customerId: delivery.customer,
        deliveryId: body.deliveryId,
        amount: body.amount,
        roundedTotalAmount: body.roundedTotalAmount,
      });
    } else {
      payment = await receivePaymentService(
        body
      );
    }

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
