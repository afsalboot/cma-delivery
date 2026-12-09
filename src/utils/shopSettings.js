"use client";

import { useSyncExternalStore } from "react";

import { SHOP } from "./shop";

// Settings kept on this phone (localStorage): who gets the shop summary on
// WhatsApp and when the evening reminder rings.

const KEY = "cma-shop-settings";

export const DEFAULT_SETTINGS = {
  shopWhatsapp: SHOP.phone,
  reminderEnabled: false,
  reminderTime: "19:00",
  // Language of WhatsApp messages to customers (bills, due reminders): "en" or "ml".
  messageLanguage: "en",
};

const listeners = new Set();
let cache = null;

const read = () => {
  if (cache) {
    return cache;
  }

  try {
    cache = { ...DEFAULT_SETTINGS, ...JSON.parse(window.localStorage.getItem(KEY) || "{}") };
  } catch {
    cache = { ...DEFAULT_SETTINGS };
  }

  return cache;
};

export const getShopSettings = () => (typeof window === "undefined" ? DEFAULT_SETTINGS : read());

export const saveShopSettings = (patch) => {
  cache = { ...read(), ...patch };
  window.localStorage.setItem(KEY, JSON.stringify(cache));
  listeners.forEach((listener) => listener());
  return cache;
};

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useShopSettings = () =>
  useSyncExternalStore(subscribe, getShopSettings, () => DEFAULT_SETTINGS);
