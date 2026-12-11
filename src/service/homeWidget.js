import { Capacitor, registerPlugin } from "@capacitor/core";

import { formatCurrency, plural } from "@/utils/format";
import { LATE_DAYS } from "@/utils/hotels";

// Android home screen widget "To collect" (CollectWidgetProvider.java).
// The app sends ready-to-show text; the widget keeps the last copy and shows it
// until the app sends a new one. In the browser (or an older APK) it does nothing.

const HomeWidget = registerPlugin("HomeWidget");

const available = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("HomeWidget");

/** Widget text from the hotels list ({ hotels, totals } from GET /hotels). */
export const buildCollectSummary = ({ hotels = [], totals } = {}) => {
  const owing = hotels.filter((hotel) => hotel.pending > 0).sort((a, b) => b.pending - a.pending);
  const lateCount = owing.filter((hotel) => (hotel.oldestDueDays ?? 0) > LATE_DAYS).length;
  const total = Math.max(0, totals?.pending ?? owing.reduce((sum, hotel) => sum + hotel.pending, 0));

  return {
    total: formatCurrency(total),
    owing: total > 0,
    summary:
      owing.length === 0
        ? "All hotels paid up"
        : `${plural(owing.length, "hotel")} ${owing.length === 1 ? "owes" : "owe"}${lateCount > 0 ? ` · ${lateCount} late` : ""}`,
    rows: owing.slice(0, 3).map((hotel) => {
      const days = hotel.oldestDueDays ?? 0;
      return {
        id: String(hotel._id),
        name: hotel.name,
        amount: formatCurrency(hotel.pending),
        days: days > 0 ? plural(days, "day") : "today",
        late: days > LATE_DAYS,
      };
    }),
    updatedAt: Date.now(),
  };
};

export const updateHomeWidget = async (list) => {
  if (!available() || !list) return;
  try {
    await HomeWidget.update({ data: buildCollectSummary(list) });
  } catch (error) {
    console.error("Could not update the home screen widget", error);
  }
};

/** Empties the widget (full logout), so it stops showing amounts. */
export const clearHomeWidget = async () => {
  if (!available()) return;
  try {
    await HomeWidget.clear();
  } catch {
    // Nothing to clear.
  }
};
