import { getOpenPayersService } from "@/server/services/duesService";

import { fail, ok } from "../../cash/respond";

// GET /api/payments/open-payers  customers who owe, with GPay names and open
// orders: used to work out who sent an incoming GPay payment.
export const GET = async () => {
  try {
    return ok(await getOpenPayersService());
  } catch (error) {
    return fail(error);
  }
};
