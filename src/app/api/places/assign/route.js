import { NextResponse } from "next/server";

import { assignPlaceTextService } from "@/server/services/placeService";

// { text, to }: move customers with an old place spelling to a place.
export const POST = async (request) => {
  try {
    return NextResponse.json(await assignPlaceTextService(await request.json()));
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 400 });
  }
};
