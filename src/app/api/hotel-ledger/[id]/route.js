import { fail, ok } from "@/server/lib/respond";
import { deleteHotelEntryService, updateHotelEntryService } from "@/server/services/hotelService";

// Manual entries only; supply entries change through their bill.
export const PUT = async (request, context) => {
  try {
    const { id } = await context.params;
    return ok(await updateHotelEntryService(id, await request.json()));
  } catch (error) {
    return fail(error);
  }
};

export const DELETE = async (request, context) => {
  try {
    const { id } = await context.params;
    return ok(await deleteHotelEntryService(id));
  } catch (error) {
    return fail(error);
  }
};
