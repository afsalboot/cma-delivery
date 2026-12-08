import { createHandoverService } from "@/server/services/cashService";

import { fail, ok } from "../respond";

// POST /api/cash/handovers { amount, notes }  cash given to the shop
export const POST = async (request) => {
  try {
    const body = await request.json().catch(() => ({}));

    return ok(await createHandoverService(body), 201);
  } catch (error) {
    return fail(error, /amount/i.test(error?.message) ? 400 : 500);
  }
};
