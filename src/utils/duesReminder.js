import { Capacitor } from "@capacitor/core";

import { formatCurrency } from "./format";

// Daily evening reminder (Android app): "N customers owe ₹X — tell the shop".
// The text is fixed when scheduled, so it is rescheduled whenever dues change.

const REMINDER_ID = 7001;
const TEST_ID = 7003;
export const REMINDER_CHANGED = "dues-reminder-changed";
// Fire to book the reminder again (e.g. after "Alarms & reminders" was allowed).
export const RESCHEDULE_REMINDER = "dues-reminder-reschedule";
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

const CHANNEL_ID = "evening-reminder";
let channelReady = null;

// Like the customer money alert: a high-importance channel, so the reminder
// drops down over the screen with sound and vibration instead of only adding
// a small icon to the status bar.
const ensureChannel = (LocalNotifications) => {
  channelReady ??= LocalNotifications.createChannel({
    id: CHANNEL_ID,
    name: "Evening reminder",
    description: "Tell the shop about today's unpaid orders",
    importance: 4,
    visibility: 1,
    vibration: true,
  }).catch((error) => {
    channelReady = null;
    throw error;
  });
  return channelReady;
};

/** True when Android lets the app ring at the exact minute ("Alarms & reminders"). */
export const canRingOnTime = async () => {
  if (!isReminderSupported()) return false;
  const { LocalNotifications } = await loadModule();
  try {
    const { exact_alarm: status } = await LocalNotifications.checkExactNotificationSetting();
    return status === "granted";
  } catch {
    return true;
  }
};

/** When the reminder will ring next (Date), or null if none is booked. */
export const nextReminderAt = async () => {
  if (!isReminderSupported()) return null;
  const { LocalNotifications } = await loadModule();
  const { notifications = [] } = await LocalNotifications.getPending();
  const pending = notifications.find((item) => item.id === REMINDER_ID);
  const on = pending?.schedule?.on;
  if (!on) return null;

  const next = new Date();
  next.setHours(Number(on.hour) || 0, Number(on.minute) || 0, 0, 0);
  if (next <= new Date()) next.setDate(next.getDate() + 1);
  return next;
};

/** A test notification in a few seconds, to check the phone shows them. */
export const sendTestReminder = async () => {
  const { LocalNotifications } = await loadModule();
  await ensureChannel(LocalNotifications);
  await LocalNotifications.schedule({
    notifications: [
      {
        id: TEST_ID,
        channelId: CHANNEL_ID,
        autoCancel: true,
        title: "Tell the shop",
        body: "Test: the evening reminder will look like this.",
        smallIcon: "ic_stat_notify",
        iconColor: "#E3262D",
        schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true },
        isExactNotification: await canRingOnTime(),
      },
    ],
  });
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
    window.dispatchEvent(new Event(REMINDER_CHANGED));
    return;
  }

  // On time when Android allows it (granted at install, no prompt); else it
  // may come a little late. Never ask: asking opens a settings screen.
  const onTime = await canRingOnTime();
  await ensureChannel(LocalNotifications);

  const [hour, minute] = String(time || "19:00").split(":").map(Number);

  await LocalNotifications.schedule({
    notifications: [
      {
        id: REMINDER_ID,
        channelId: CHANNEL_ID,
        autoCancel: true,
        title: "Tell the shop",
        body: reminderText({ count, total }),
        largeBody: reminderText({ count, total }),
        smallIcon: "ic_stat_notify",
        iconColor: "#E3262D",
        schedule: { on: { hour, minute }, allowWhileIdle: true },
        isExactNotification: onTime,
        extra: { route: REMINDER_ROUTE },
      },
    ],
  });
  window.dispatchEvent(new Event(REMINDER_CHANGED));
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
