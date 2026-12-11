import { Capacitor } from "@capacitor/core";

import { formatCurrency } from "./format";

// Daily evening reminder (Android app): "N customers owe ₹X — tell the shop".
// The text is fixed when scheduled, so it is rescheduled whenever dues change.

const REMINDER_ID = 7001;
export const REMINDER_ROUTE = "/summary";

export const isReminderSupported = () =>
  Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("LocalNotifications");

// Never resolve a promise with a plugin proxy: it answers `then`, so the
// await never finishes (the "Enable" button kept loading). Load the module
// and read .LocalNotifications only after the await.
const loadModule = () => import("@capacitor/local-notifications");

/** Ask for notification permission; true if allowed. */
export const requestReminderPermission = async () => {
  if (!isReminderSupported()) {
    return false;
  }

  const { LocalNotifications } = await loadModule();
  const current = await LocalNotifications.checkPermissions();

  if (current.display === "granted") {
    return true;
  }

  const { display } = await LocalNotifications.requestPermissions();

  return display === "granted";
};

const reminderText = ({ count, total }) =>
  count > 0
    ? `${count} customer${count === 1 ? "" : "s"} owe ${formatCurrency(total)}. Send today's summary to the shop.`
    : "No pending dues. Send today's summary to the shop.";

/** Cancel the old reminder and, if enabled, schedule it daily at `time` ("HH:MM"). */
export const scheduleDuesReminder = async ({ enabled, time, count = 0, total = 0 }) => {
  if (!isReminderSupported()) {
    return;
  }

  const { LocalNotifications } = await loadModule();
  await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] });

  if (!enabled) {
    return;
  }

  const [hour, minute] = String(time || "19:00").split(":").map(Number);

  await LocalNotifications.schedule({
    notifications: [
      {
        id: REMINDER_ID,
        title: "Tell the shop",
        body: reminderText({ count, total }),
        largeBody: reminderText({ count, total }),
        smallIcon: "ic_stat_notify",
        iconColor: "#E3262D",
        schedule: { on: { hour, minute }, allowWhileIdle: true },
        // A few minutes late is fine for this reminder. Exact alarms need the
        // "Alarms & reminders" permission, and asking for it opened that
        // settings screen on every reschedule (whenever dues changed).
        isExactNotification: false,
        extra: { route: REMINDER_ROUTE },
      },
    ],
  });
};

/** Run `onOpen(route)` when the reminder is tapped. Returns a cleanup function. */
export const onReminderTap = (onOpen) => {
  if (!isReminderSupported()) {
    return () => {};
  }

  let handle = null;
  let cancelled = false;

  loadModule().then(async ({ LocalNotifications }) => {
    const listener = await LocalNotifications.addListener("localNotificationActionPerformed", ({ notification }) => {
      // Other notifications (customer money alerts) just open the app.
      if (notification?.id !== REMINDER_ID && !notification?.extra?.route) return;
      onOpen(notification?.extra?.route || REMINDER_ROUTE);
    });

    if (cancelled) {
      listener.remove();
    } else {
      handle = listener;
    }
  });

  return () => {
    cancelled = true;
    handle?.remove();
  };
};
