import { NextResponse } from "next/server";

import {
  generateWhatsappMessage,
} from "@/server/services/whatsappService";

export const GET = async (
  request,
  context
) => {
  try {
    const { id } = await context.params;
    const lang = request.nextUrl.searchParams.get("lang") === "ml" ? "ml" : "en";

    const message =
      await generateWhatsappMessage(
        id,
        { lang }
      );

    return NextResponse.json({
      success: true,
      message,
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
