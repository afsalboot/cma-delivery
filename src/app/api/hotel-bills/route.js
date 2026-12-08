import { fail, ok } from "@/server/lib/respond";
import { saveHotelBillService } from "@/server/services/hotelService";

// POST /api/hotel-bills  { id?, hotelId, date, items, amount, note, payment? }
// Creates or (with id) updates a supply bill and its ledger entries atomically.
export const POST = async (request) => {
  try {
    return ok(await saveHotelBillService(await request.json()));
  } catch (error) {
    return fail(error);
  }
};
