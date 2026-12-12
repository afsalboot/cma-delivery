import { fail, ok } from "@/server/lib/respond";
import { getShopService, saveShopService } from "@/server/services/shopService";

// GET -> { name, address, phone, gpay, upiIds: [{ id, label, upi }], defaultUpi, payPerOrder }
export const GET = async () => {
  try {
    return ok(await getShopService());
  } catch (error) {
    return fail(error);
  }
};

// PUT any of those fields -> the saved shop details.
export const PUT = async (request) => {
  try {
    return ok(await saveShopService(await request.json()));
  } catch (error) {
    return fail(error);
  }
};
