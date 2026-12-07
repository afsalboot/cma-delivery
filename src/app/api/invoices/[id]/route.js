import { NextResponse } from "next/server";

import {
  getInvoiceService,
} from "@/server/services/invoiceService";

export const GET = async (
  request,
  context
) => {
  try {
    const { id } = await context.params;

    const invoice =
      await getInvoiceService(
        id
      );

    return NextResponse.json({
      success: true,
      data: invoice,
    });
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
