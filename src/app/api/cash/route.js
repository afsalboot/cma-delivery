import { getCashSummaryService } from "@/server/services/cashService";

import { fail, ok } from "./respond";

// GET /api/cash?from=ISO&to=ISO&tz=-330  money for that day + cash in hand
export const GET = async (request) => {
  try {
    const { searchParams } = new URL(request.url);

    return ok(
      await getCashSummaryService({
        from: searchParams.get("from"),
        to: searchParams.get("to"),
        tzOffset: Number(searchParams.get("tz") || 0),
      }),
    );
  } catch (error) {
    return fail(error);
  }
};
