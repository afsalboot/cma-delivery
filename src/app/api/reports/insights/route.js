import { getInsightsService } from "@/server/services/reportService";

import { fail, ok } from "../../cash/respond";

// GET /api/reports/insights  month comparison, daily/weekday/hour patterns,
// cash vs GPay by month, dues ageing, top customers and places.
export const GET = async () => {
  try {
    return ok(await getInsightsService());
  } catch (error) {
    return fail(error);
  }
};
