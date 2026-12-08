import { getDuesService } from "@/server/services/duesService";

import { fail, ok } from "../cash/respond";

// GET /api/dues?since=ISO  who owes money (shared rule in src/lib/dues.js)
export const GET = async (request) => {
  try {
    const since = new URL(request.url).searchParams.get("since");

    return ok(await getDuesService({ since }));
  } catch (error) {
    return fail(error);
  }
};
