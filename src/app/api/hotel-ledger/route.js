import { fail, ok } from "@/server/lib/respond";
import { addHotelEntryService } from "@/server/services/hotelService";

// POST /api/hotel-ledger  { id?, hotelId, type: payment|food|adjust, amount, date, mode?, direction?, allocatedTo?, note? }
export const POST = async (request) => {
  try {
    return ok(await addHotelEntryService(await request.json()), 201);
  } catch (error) {
    return fail(error);
  }
};
