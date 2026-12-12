import { NextResponse } from "next/server";

import { addGpayNameService } from "@/server/services/customerService";

// POST { name }: remember one more name this customer's GPay money arrives under.
export const POST = async (request, context) => {
  try {
    const { id } = await context.params;
    const { name } = await request.json();

    return NextResponse.json(await addGpayNameService(id, name));
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
};
