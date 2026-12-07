import { getDateKey } from "./format";

// Today's chicken rate per kg, saved on this device so every new order can
// reuse it. Stored with the date, so it expires on its own the next day.
const STORAGE_KEY = "cma.chickenRate";

/** @returns {number | null} today's rate, or null if not set today */
export const getTodayRate = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    const rate = Number(saved?.rate);

    return saved?.date === getDateKey(new Date()) && rate > 0 ? rate : null;
  } catch {
    return null;
  }
};

export const saveTodayRate = (rate) => {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ date: getDateKey(new Date()), rate: Number(rate) }),
    );
  } catch {
    // Storage blocked: the rate still applies to this order.
  }
};

export const clearTodayRate = () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
};
