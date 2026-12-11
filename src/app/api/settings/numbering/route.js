import { fail, ok } from "@/server/lib/respond";
import { getNumberingService, saveNumberingService } from "@/server/services/numberingService";

// GET -> { order, hotel }: each { prefix, date, padding, reset, next }.
export const GET = async () => {
  try {
    return ok(await getNumberingService());
  } catch (error) {
    return fail(error);
  }
};

// PUT { kind, prefix, date, padding, reset, next? } -> the saved rules for that kind.
export const PUT = async (request) => {
  try {
    return ok(await saveNumberingService(await request.json()));
  } catch (error) {
    return fail(error);
  }
};
