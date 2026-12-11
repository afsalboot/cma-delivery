import { isReminderSupported, requestReminderPermission } from "./duesReminder";

// "Rahim owes you ₹450" as a real phone notification (Android app): it drops
// down from the top like any other app's notification and stays in the
// notification bar. Returns false when it can't (browser, permission refused),
// so the caller shows the in-app message instead.

const ALERT_ID = 7002; // one at a time: a new customer replaces the last alert
const CHANNEL_ID = "customer-money";

let channelReady = null;

// Android only pops a notification down over the screen ("heads-up") when its
// channel has high importance; the default channel just adds an icon.
const ensureChannel = (LocalNotifications) => {
  channelReady ??= LocalNotifications.createChannel({
    id: CHANNEL_ID,
    name: "Customer money alerts",
    description: "When a customer you pick owes you, or you owe them",
    importance: 4,
    visibility: 1,
    vibration: true,
  }).catch((error) => {
    channelReady = null;
    throw error;
  });
  return channelReady;
};

/** @param {{ title: string, body: string }} alert */
export const showCustomerAlert = async ({ title, body }) => {
  if (!isReminderSupported()) return false;

  try {
    if (!(await requestReminderPermission())) return false;

    const { LocalNotifications } = await import("@capacitor/local-notifications");
    await ensureChannel(LocalNotifications);
    await LocalNotifications.cancel({ notifications: [{ id: ALERT_ID }] });
    await LocalNotifications.schedule({
      notifications: [
        {
          id: ALERT_ID,
          channelId: CHANNEL_ID,
          title,
          body,
          largeBody: body,
          smallIcon: "ic_stat_notify",
          iconColor: "#E3262D",
          autoCancel: true,
          // No `route`: tapping it just brings the app to the front.
          extra: { kind: "customer-money" },
        },
      ],
    });
    return true;
  } catch (error) {
    console.warn("Customer alert notification failed", error);
    return false;
  }
};

/** Takes the alert away (e.g. another customer without dues was picked). */
export const clearCustomerAlert = async () => {
  if (!isReminderSupported()) return;
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    await LocalNotifications.cancel({ notifications: [{ id: ALERT_ID }] });
  } catch {
    // Nothing to clear.
  }
};
