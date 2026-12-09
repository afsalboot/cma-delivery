"use client";

import { Capacitor, registerPlugin } from "@capacitor/core";

// App-local Android plugin (android/app/.../ContactPickerPlugin.java).
const ContactPicker = registerPlugin("ContactPicker");

/** True inside the Android app version that has the contacts picker. */
export const canPickContact = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("ContactPicker");

/**
 * Indian mobile numbers as 10 digits: "+91 98470 12345" and "098470-12345"
 * both become "9847012345". Anything else is kept as digits (and a leading +).
 */
export const tidyPhone = (value) => {
  const raw = String(value || "").trim();
  const digits = raw.replace(/\D/g, "");

  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  if (digits.length === 10) return digits;
  return raw.startsWith("+") ? `+${digits}` : digits;
};

/** Last 10 digits, for comparing numbers written in different ways. */
export const phoneKey = (value) => String(value || "").replace(/\D/g, "").slice(-10);

/**
 * Opens the phone's contacts. Resolves { name, phone } or null if cancelled.
 */
export const pickContactPhone = async () => {
  const result = await ContactPicker.pickPhone();
  if (!result || result.cancelled || !result.phone) return null;
  return { name: (result.name || "").trim(), phone: tidyPhone(result.phone) };
};
