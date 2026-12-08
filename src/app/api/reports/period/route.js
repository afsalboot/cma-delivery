import { getPeriodReportService } from "@/server/services/reportService";

import { fail, ok } from "../../cash/respond";

// GET /api/reports/period?from=YYYY-MM-DD&to=YYYY-MM-DD  (IST days, inclusive)
export const GET = async (request) => {
  try {
    const { searchParams } = new URL(request.url);

    return ok(await getPeriodReportService({ from: searchParams.get("from"), to: searchParams.get("to") }));
  } catch (error) {
    // Bad dates are the user's to fix, not a server error.
    return fail(error, /date|range/i.test(error?.message || "") ? 400 : 500);
  }
};
