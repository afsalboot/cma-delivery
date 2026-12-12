import { Capacitor, registerPlugin } from "@capacitor/core";

import { parsePaymentNotice, SOURCES } from "@/lib/paymentNotice";

// Incoming GPay / bank payments caught from phone notifications (Android app,
// PaymentListenerService.java). Each one waits in "Payments to check" until
// it is marked to a customer or skipped. A QR on screen gets first claim on a
// payment of its amount, so it can save itself.
//
// Kept on this phone only (localStorage): it is the only phone that sees the
// notifications. In the browser, or an APK older than 1.0.14, nothing happens.

const PaymentListener = registerPlugin("PaymentListener");

const STORE_KEY = "cma.incomingPayments";
const CHANGE_EVENT = "cma:incoming-payments";
const KEEP_DONE_MS = 3 * 24 * 60 * 60 * 1000;
const KEEP_MAX = 80;
// The same payment often comes twice: the GPay notification and the bank SMS.
const SAME_PAYMENT_MS = 3 * 60 * 1000;

export const isPaymentWatchAvailable = () =>
  typeof window !== "undefined" && Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("PaymentListener");

export const isPaymentWatchEnabled = async () => {
  if (!isPaymentWatchAvailable()) return false;
  try {
    return Boolean((await PaymentListener.isEnabled()).enabled);
  } catch {
    return false;
  }
};

export const openPaymentWatchSettings = () => PaymentListener.openSettings();

/** Last captured notifications as the phone saw them (for the learning screen). */
export const getRecentNotices = async () => {
  if (!isPaymentWatchAvailable()) return [];
  try {
    return (await PaymentListener.getRecent()).items || [];
  } catch {
    return [];
  }
};

export const clearRecentNotices = () => PaymentListener.clearRecent();

// Store ----------------------------------------------------------------------

const read = () => {
  try {
    const items = JSON.parse(localStorage.getItem(STORE_KEY) || "[]");
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
};

const write = (items) => {
  const now = Date.now();
  const kept = items
    .filter((item) => item.status === "pending" || item.status === "claimed" || now - (item.doneAt || item.receivedAt) < KEEP_DONE_MS)
    .sort((a, b) => b.receivedAt - a.receivedAt)
    .slice(0, KEEP_MAX);

  localStorage.setItem(STORE_KEY, JSON.stringify(kept));
  window.dispatchEvent(new Event(CHANGE_EVENT));
};

const update = (id, patch) => write(read().map((item) => (item.id === id ? { ...item, ...patch } : item)));

/** All kept payments, newest first. */
export const listPayments = () => (typeof window === "undefined" ? [] : read());

export const pendingPayments = () => listPayments().filter((item) => item.status === "pending");

export const onPaymentsChange = (callback) => {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
};

/** Marked to a customer. */
export const markPaymentDone = (id, { customerId, customerName, how = "picked" } = {}) =>
  update(id, { status: "done", customerId, customerName, how, doneAt: Date.now() });

/** Not a customer's payment. */
export const ignorePayment = (id) => update(id, { status: "ignored", doneAt: Date.now() });

/** Back to "Payments to check" (a QR let it go, or Undo). */
export const releasePayment = (id) => update(id, { status: "pending", customerId: undefined, customerName: undefined, how: undefined, doneAt: undefined });

/** After the app was closed mid-countdown, nothing holds "claimed" payments. */
export const releaseStaleClaims = () => {
  const items = read();
  if (items.some((item) => item.status === "claimed")) {
    write(items.map((item) => (item.status === "claimed" ? { ...item, status: "pending" } : item)));
  }
};

// QR claims ------------------------------------------------------------------

const claimers = new Set();
const SAME_AMOUNT = (a, b) => Math.abs(Number(a) - Number(b)) < 0.01;

const offerToClaimers = (payment) => {
  for (const claimer of claimers) {
    if (SAME_AMOUNT(claimer.amount, payment.amount) && payment.receivedAt >= claimer.since - 10_000) {
      update(payment.id, { status: "claimed" });
      claimers.delete(claimer);
      claimer.onMatch({ ...payment, status: "claimed" });
      return true;
    }
  }
  return false;
};

/**
 * A QR asks for the next payment of `amount` that comes in from now on.
 * onMatch(payment) runs once. Returns a function to stop waiting.
 */
export const watchForPayment = ({ amount, onMatch, since = Date.now() }) => {
  const claimer = { amount: Number(amount), since, onMatch };
  claimers.add(claimer);

  // Already arrived (the notification beat the QR on screen).
  const early = pendingPayments()
    .filter((item) => SAME_AMOUNT(item.amount, amount) && item.receivedAt >= since - 10_000)
    .sort((a, b) => a.receivedAt - b.receivedAt)[0];
  if (early) offerToClaimers(early);

  return () => claimers.delete(claimer);
};

// Taking notifications from the phone ------------------------------------------

const listeners = new Set();

/** New payments that nobody claimed: callback(payment). */
export const onNewPayment = (callback) => {
  listeners.add(callback);
  return () => listeners.delete(callback);
};

const isSms = (source) => source === "SMS";

const PKG_OF_SOURCE = Object.fromEntries(Object.entries(SOURCES).map(([pkg, source]) => [source, pkg]));

// GPay for Business shows the same payment again later, e.g. title "Payments you
// receive will be shown here" with "₹1 received from MR A R C A at 12:38am" under
// it. That sentence (spaces ignored) names one payment, wherever it appears.
const fingerprintOf = (source, { title = "", text = "" } = {}) => {
  const match = /(?:₹|\brs\.?)\s*[\d,.]+\s+received from\s+.+?\s+at\s+\d{1,2}:\d{2}\s*[ap]m/i.exec(`${title}\n${text}`);
  return match ? `${source}|${match[0].replace(/\s+/g, "").toLowerCase()}` : "";
};

/**
 * Payments caught before a reading fix keep what the old code read. Read the
 * ones still waiting again, so they get the name (and fingerprint) now.
 */
const rereadStored = () => {
  let changed = false;
  const items = read().map((item) => {
    if (!item.raw) return item;
    const next = { ...item };
    if (item.status === "pending" && !item.payerName) {
      const parsed = parsePaymentNotice({ pkg: PKG_OF_SOURCE[item.source] || "", ...item.raw });
      if (parsed.payerName) next.payerName = parsed.payerName;
      if (!next.payerVpa && parsed.payerVpa) next.payerVpa = parsed.payerVpa;
    }
    if (!item.fingerprint) next.fingerprint = fingerprintOf(item.source, item.raw);
    if (next.payerName !== item.payerName || next.payerVpa !== item.payerVpa || next.fingerprint !== (item.fingerprint || "")) {
      changed = true;
    }
    return next;
  });
  if (changed) write(items);
};

const isDuplicate = (items, payment) =>
  items.some(
    (item) =>
      item.id === payment.id ||
      (payment.fingerprint && item.fingerprint === payment.fingerprint) ||
      (SAME_AMOUNT(item.amount, payment.amount) &&
        isSms(item.source) !== isSms(payment.source) &&
        Math.abs(item.receivedAt - payment.receivedAt) < SAME_PAYMENT_MS),
  );

let syncing = null;

/** Takes the captured notifications from the phone, keeps the incoming payments. */
export const syncPayments = () => {
  if (!isPaymentWatchAvailable()) return Promise.resolve([]);

  syncing ??= (async () => {
    try {
      rereadStored();
      const { items = [] } = await PaymentListener.getQueue();
      if (items.length === 0) return [];

      const stored = read();
      const added = [];

      for (const notice of items) {
        const parsed = parsePaymentNotice(notice);
        if (!parsed.incoming) continue;

        const payment = {
          id: String(notice.id),
          amount: parsed.amount,
          payerName: parsed.payerName,
          payerVpa: parsed.payerVpa,
          source: parsed.source,
          receivedAt: Number(notice.postTime) || Date.now(),
          status: "pending",
          raw: { title: notice.title || "", text: notice.text || "" },
        };
        payment.fingerprint = fingerprintOf(payment.source, payment.raw);

        if (isDuplicate([...stored, ...added], payment)) {
          // Keep the better name if the second copy has one.
          const twin = [...stored, ...added].find((item) => SAME_AMOUNT(item.amount, payment.amount) && Math.abs(item.receivedAt - payment.receivedAt) < SAME_PAYMENT_MS);
          if (twin && !twin.payerName && payment.payerName) twin.payerName = payment.payerName;
          if (twin && !twin.payerVpa && payment.payerVpa) twin.payerVpa = payment.payerVpa;
          continue;
        }

        added.push(payment);
      }

      write([...stored, ...added]);
      await PaymentListener.ack({ ids: items.map((item) => String(item.id)) });

      for (const payment of added.sort((a, b) => a.receivedAt - b.receivedAt)) {
        if (!offerToClaimers(payment)) {
          listeners.forEach((callback) => callback(payment));
        }
      }

      return added;
    } catch (error) {
      console.warn("Couldn't read payment notifications", error);
      return [];
    } finally {
      syncing = null;
    }
  })();

  return syncing;
};

/** Live: a notification arrived while the app is open. Returns a stop function. */
export const listenForNotices = async (callback) => {
  if (!isPaymentWatchAvailable()) return () => {};
  const handle = await PaymentListener.addListener("payment", callback);
  return () => handle.remove();
};
