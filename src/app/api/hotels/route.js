import { fail, ok } from "@/server/lib/respond";
import { createHotelService, getHotelsSummaryService } from "@/server/services/hotelService";

// GET /api/hotels   all hotels with pending + totals
export const GET = async () => {
  try {
    return ok(await getHotelsSummaryService());
  } catch (error) {
    return fail(error);
  }
};

// POST /api/hotels  { name, phone, place, paymentMode, openingBalance, openingBalanceDate, notes }
export const POST = async (request) => {
  try {
    return ok(await createHotelService(await request.json()), 201);
  } catch (error) {
    return fail(error);
  }
};
