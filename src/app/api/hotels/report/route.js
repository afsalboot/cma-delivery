import { fail, ok } from "@/server/lib/respond";
import { getHotelsReportService } from "@/server/services/hotelService";

// GET /api/hotels/report?from=YYYY-MM-DD&to=YYYY-MM-DD   hotel money for a period
export const GET = async (request) => {
  try {
    const { searchParams } = new URL(request.url);
    return ok(await getHotelsReportService({ from: searchParams.get("from"), to: searchParams.get("to") }));
  } catch (error) {
    return fail(error);
  }
};
