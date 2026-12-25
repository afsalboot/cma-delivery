import { getInsightsService } from "@/server/services/reportService";

import { fail, ok } from "../../cash/respond";

// GET /api/reports/insights?mode=month&month=YYYY-MM | mode=year&year=YYYY |
// mode=custom&from=YYYY-MM-DD&to=YYYY-MM-DD  (IST; default: this month)
// Comparison, orders trend, weekday/hour patterns, cash vs GPay by month,
// dues ageing, top customers and places.
export const GET = async (request) => {
  try {
    const { searchParams } = new URL(request.url);
    const pick = Object.fromEntries(
      ["mode", "month", "year", "from", "to"].map((name) => [name, searchParams.get(name) || undefined]),
    );

    return ok(await getInsightsService(pick));
  } catch (error) {
    // Bad dates are the user's to fix, not a server error.
    return fail(error, /date|range/i.test(error?.message || "") ? 400 : 500);
  }
};
