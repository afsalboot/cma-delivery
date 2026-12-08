import { Capacitor } from "@capacitor/core";

import { formatCurrency } from "./format";

// Daily evening reminder (Android app): "N customers owe ₹X — tell the shop".
// The text is fixed when scheduled, so it is rescheduled whenever dues change.

const REMINDER_ID = 7001;
export const REMINDER_ROUTE = "/summary";

export const isReminderSupported = () =>
  Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("LocalNotifications");

// Destructure the module: never resolve a promise with a plugin proxy.
const plugin = async () => (await import("@capacitor/local-notifications")).LocalNotifications;

/** Ask for notification permission; true if allowed. */
export const requestReminderPermission = async () => {
  if (!isReminderSupported()) {
    return false;
  }

  const LocalNotifications = await plugin();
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

  const LocalNotifications = await plugin();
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

  plugin().then(async (LocalNotifications) => {
    const listener = await LocalNotifications.addListener("localNotificationActionPerformed", ({ notification }) => {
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
