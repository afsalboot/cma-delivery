import { fail, ok } from "@/server/lib/respond";
import { deleteHotelService, getHotelDetailService, updateHotelService } from "@/server/services/hotelService";

// GET /api/hotels/:id?from=YYYY-MM-DD&to=YYYY-MM-DD   bills, allocation, passbook
export const GET = async (request, context) => {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);

    return ok(
      await getHotelDetailService(id, {
        from: searchParams.get("from") || undefined,
        to: searchParams.get("to") || undefined,
      }),
    );
  } catch (error) {
    return fail(error);
  }
};

export const PUT = async (request, context) => {
  try {
    const { id } = await context.params;
    return ok(await updateHotelService(id, await request.json()));
  } catch (error) {
    return fail(error);
  }
};

export const DELETE = async (request, context) => {
  try {
    const { id } = await context.params;
    return ok(await deleteHotelService(id));
  } catch (error) {
    return fail(error);
  }
};
