import { Capacitor, registerPlugin } from "@capacitor/core";

import { formatCurrency, plural } from "@/utils/format";

// Android home screen widgets (CollectWidgetProvider.java, TodayWidgetProvider.java):
// - "Who owes you": customers' dues, top three, tap one to open them.
// - "Today": orders, cash in hand, unpaid today, plus New delivery / Tell the shop.
// The app sends ready-to-show text; each widget keeps the last copy until the
// app sends a new one. In the browser (or an older APK) this does nothing.

const HomeWidget = registerPlugin("HomeWidget");

const available = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("HomeWidget");

// Same colours as Dues by area: unpaid more than a week is late.
const LATE_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

const daysSince = (when) => {
  if (!when) return 0;
  const start = new Date(when);
  start.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today - start) / DAY));
};

/** "Who owes you" from the dues ({ rows, total, count }) of GET /cash. */
export const buildDuesSummary = (dues) => {
  const rows = dues?.rows || [];
  const total = Math.max(0, Number(dues?.total || 0));
  const late = rows.filter((row) => daysSince(row.oldest) > LATE_DAYS).length;

  return {
    title: "Who owes you",
    path: "/dues",
    total: formatCurrency(total),
    owing: total > 0,
    summary:
      rows.length === 0
        ? "Everyone has paid"
        : `${plural(rows.length, "customer")}${late > 0 ? ` · ${late} late` : ""}`,
    rows: rows.slice(0, 3).map((row) => {
      const days = daysSince(row.oldest);
      return {
        name: row.name,
        amount: formatCurrency(row.due),
        days: days > 0 ? plural(days, "day") : "today",
        late: days > LATE_DAYS,
        path: `/customers/${row.id}`,
      };
    }),
    updatedAt: Date.now(),
  };
};

/** "Today" from GET /cash for today. */
export const buildTodaySummary = (cash) => ({
  orders: String(cash?.orders?.count ?? 0),
  cash: formatCurrency(cash?.cashInHand?.amount ?? 0),
  unpaid: formatCurrency(cash?.orders?.unpaid ?? 0),
  unpaidOwing: Number(cash?.orders?.unpaid || 0) > 0,
  updatedAt: Date.now(),
});

/** Sends both widgets their text from today's cash summary. */
export const updateHomeWidgets = async (cash) => {
  if (!available() || !cash) return;
  try {
    await HomeWidget.updateWidgets({ collect: buildDuesSummary(cash.dues), today: buildTodaySummary(cash) });
  } catch (error) {
    // Older APK without these widgets: nothing to update.
    console.warn("Could not update the home screen widgets", error);
  }
};

/** Empties the widgets (full logout), so they stop showing amounts. */
export const clearHomeWidget = async () => {
  if (!available()) return;
  try {
    await HomeWidget.clear();
  } catch {
    // Nothing to clear.
  }
};
