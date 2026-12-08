import { deleteHandoverService } from "@/server/services/cashService";

import { fail, ok } from "../../respond";

// DELETE /api/cash/handovers/:id  undo a handover entered by mistake
export const DELETE = async (request, context) => {
  try {
    const { id } = await context.params;

    return ok(await deleteHandoverService(id));
  } catch (error) {
    return fail(error, /not found/i.test(error?.message) ? 404 : 500);
  }
};
