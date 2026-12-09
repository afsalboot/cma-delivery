import { NextResponse } from "next/server";

import { createPlaceService, listPlacesService } from "@/server/services/placeService";

export const GET = async () => {
  try {
    return NextResponse.json(await listPlacesService());
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
};

export const POST = async (request) => {
  try {
    const place = await createPlaceService(await request.json());

    return NextResponse.json(place, { status: 201 });
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 400 });
  }
};
