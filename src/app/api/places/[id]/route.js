import { NextResponse } from "next/server";

import { deletePlaceService, updatePlaceService } from "@/server/services/placeService";

export const PUT = async (request, context) => {
  try {
    const { id } = await context.params;

    return NextResponse.json(await updatePlaceService(id, await request.json()));
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 400 });
  }
};

// Optional ?moveTo=<place name>: move this place's customers there first.
export const DELETE = async (request, context) => {
  try {
    const { id } = await context.params;
    const moveTo = new URL(request.url).searchParams.get("moveTo") || undefined;

    return NextResponse.json(await deletePlaceService(id, { moveTo }));
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 400 });
  }
};
