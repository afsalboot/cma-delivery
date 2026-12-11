import { numbering } from "../db";

// Bill number rules (Settings): one set for orders, one for hotel bills.
// The database fills in defaults and makes the numbers; this checks input.

export const KINDS = ["order", "hotel"];
export const DATE_FORMATS = ["", "YYYYMMDD", "YYMMDD", "DDMMYY", "DDMMYYYY", "YYYYMM", "YYYYMMDD-HH24MI"];
export const RESETS = ["never", "daily", "monthly", "yearly"];

const PREFIX = /^[A-Za-z0-9/_-]{0,12}$/;

export const getNumberingService = async () => {
  const [order, hotel] = await Promise.all(KINDS.map((kind) => numbering.state(kind)));
  return { order, hotel };
};

export const saveNumberingService = async ({ kind, prefix = "", date = "", padding = 4, reset = "never", next } = {}) => {
  if (!KINDS.includes(kind)) {
    throw Object.assign(new Error("Choose orders or hotel bills."), { status: 400 });
  }

  const cleanPrefix = String(prefix ?? "").trim();
  if (!PREFIX.test(cleanPrefix)) {
    throw Object.assign(new Error("Prefix: up to 12 letters, numbers, - / or _."), { status: 400 });
  }
  if (!DATE_FORMATS.includes(date)) {
    throw Object.assign(new Error("Choose a date style from the list."), { status: 400 });
  }
  const digits = Number(padding);
  if (!Number.isInteger(digits) || digits < 1 || digits > 8) {
    throw Object.assign(new Error("Digits must be from 1 to 8."), { status: 400 });
  }
  if (!RESETS.includes(reset)) {
    throw Object.assign(new Error("Choose when the count starts again."), { status: 400 });
  }

  let nextNumber = null;
  if (next !== undefined && next !== null && next !== "") {
    nextNumber = Number(next);
    if (!Number.isInteger(nextNumber) || nextNumber < 1 || nextNumber > 999999999) {
      throw Object.assign(new Error("Next number must be a whole number from 1."), { status: 400 });
    }
  }

  return numbering.save(kind, { prefix: cleanPrefix, date, padding: digits, reset }, nextNumber);
};
