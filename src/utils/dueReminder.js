"use client";

import { useSyncExternalStore } from "react";

import { SHOP } from "./shop";
import { getShopSettings } from "./shopSettings";
import { formatCurrency, formatDate } from "./format";
import { openWhatsappText } from "./shareBill";

// WhatsApp reminders to customers who owe money.

/** Message for one customer: { name, due, orders, oldest }, in the shop's message language. */
export const dueReminderText = ({ name, due, orders, oldest }, lang = getShopSettings().messageLanguage) =>
  lang === "ml"
    ? [
        `നമസ്കാരം ${String(name || "").trim()},`.replace(" ,", ","),
        "",
        `${SHOP.name}-ൽ നിന്നുള്ള ഒരു ഓർമ്മപ്പെടുത്തൽ.`,
        `അടയ്ക്കാനുള്ള തുക: *${formatCurrency(due)}*${orders ? ` (${orders} ഓർഡർ${oldest ? `, ${formatDate(oldest)} മുതൽ` : ""})` : ""}.`,
        "",
        `${SHOP.gpay} എന്ന നമ്പറിലേക്ക് GPay ചെയ്യാം.`,
        "നന്ദി!",
      ].join("\n")
    : [
    `Hi ${String(name || "").trim() || "there"},`,
    "",
    `This is a friendly reminder from ${SHOP.name}.`,
    `Pending amount: *${formatCurrency(due)}*${orders ? ` (${orders} order${orders === 1 ? "" : "s"}${oldest ? ` since ${formatDate(oldest)}` : ""})` : ""}.`,
    "",
    `You can pay by GPay to ${SHOP.gpay}.`,
    "Thank you!",
  ].join("\n");

// When each customer was last reminded, kept on the phone: { [customerId]: ISO time }.
const STORAGE_KEY = "cma.reminded";
const listeners = new Set();
let cache = null;

const read = () => {
  if (cache) return cache;
  try {
    cache = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
  } catch {
    cache = {};
  }
  return cache;
};

const markReminded = (customerId) => {
  const next = { ...read(), [customerId]: new Date().toISOString() };

  // Forget reminders older than 30 days.
  const cutoff = Date.now() - 30 * 86400000;
  Object.keys(next).forEach((id) => {
    if (new Date(next[id]).getTime() < cutoff) delete next[id];
  });

  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  listeners.forEach((listener) => listener());
};

/** { [customerId]: ISO time } of reminders sent, live. */
export const useReminded = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read,
    () => ({}),
  );

/** Sent today (local date)? */
export const remindedToday = (reminded, customerId) => {
  const at = reminded?.[customerId];
  return Boolean(at) && new Date(at).toDateString() === new Date().toDateString();
};

/** Open WhatsApp with the reminder for this customer (row needs id, phone). */
export const sendDueReminder = (row) => {
  if (!row?.phone) {
    throw new Error("This customer has no phone number saved");
  }

  markReminded(row.id);
  openWhatsappText(row.phone, dueReminderText(row));
};
