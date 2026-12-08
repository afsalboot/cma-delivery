import { NextResponse } from "next/server";

import {
  createDeliveryService,
  getDeliveriesService,
} from "@/server/services/deliveryService";

// GET /api/deliveries?page&limit&from&to&status&customerId (all optional)
export const GET = async (request) => {
  try {
    const params = Object.fromEntries(new URL(request.url).searchParams);
    const result = await getDeliveriesService(params);

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error.message,
      },
      { status: 500 }
    );
  }
};

export const POST = async (
  request
) => {
  try {
    const body =
      await request.json();

    const delivery =
      await createDeliveryService(
        body
      );

    return NextResponse.json(
      {
        success: true,
        data: delivery,
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error.message,
      },
      { status: 500 }
    );
  }
};