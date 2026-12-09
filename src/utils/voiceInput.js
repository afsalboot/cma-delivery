"use client";

import { Capacitor, registerPlugin } from "@capacitor/core";

// App-local Android plugin (android/app/.../VoiceInputPlugin.java).
const VoiceInput = registerPlugin("VoiceInput");

/** True inside the Android app version that has voice input. */
export const canUseVoice = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("VoiceInput");

/** Opens the phone's speech screen once. Resolves the best guess, or null if cancelled. */
export const listenOnce = async (prompt = "Say the order") => {
  const result = await VoiceInput.listen({ language: "en-IN", prompt });
  if (!result || result.cancelled) return null;
  return (result.texts || [])[0] || null;
};
