import { fail, ok } from "@/server/lib/respond";
import { deleteHotelBillService, getHotelBillService } from "@/server/services/hotelService";

export const GET = async (request, context) => {
  try {
    const { id } = await context.params;
    return ok(await getHotelBillService(id));
  } catch (error) {
    return fail(error);
  }
};

// Deletes the bill, its supply entry and the payment typed on that bill.
// Payments added on the hotel page stay and are re-allocated.
export const DELETE = async (request, context) => {
  try {
    const { id } = await context.params;
    return ok(await deleteHotelBillService(id));
  } catch (error) {
    return fail(error);
  }
};
