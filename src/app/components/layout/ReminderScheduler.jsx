"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { getDues } from "@/service/cashApi";
import { useQuery } from "@/utils/queryCache";
import { RESCHEDULE_REMINDER, onReminderTap, scheduleDuesReminder } from "@/utils/duesReminder";
import { useShopSettings } from "@/utils/shopSettings";

// Keeps the evening "Tell the shop" reminder up to date with the current dues,
// and opens the summary when the reminder is tapped. Renders nothing.
export default function ReminderScheduler() {
  const router = useRouter();
  // Just the dues totals (small request), not every order.
  const { data, loading } = useQuery("dues", () => getDues(), { staleTime: 60000, refetchInterval: 120000 });
  const { reminderEnabled, reminderTime } = useShopSettings();

  // Bumped to book again: when asked, and when the app comes back to the
  // front (the "Alarms & reminders" setting may have changed meanwhile).
  const [bump, setBump] = useState(0);
  useEffect(() => {
    const again = () => setBump((value) => value + 1);
    const onVisible = () => document.visibilityState === "visible" && again();
    window.addEventListener(RESCHEDULE_REMINDER, again);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(RESCHEDULE_REMINDER, again);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const count = data?.count || 0;
  const total = data?.total || 0;

  useEffect(() => {
    // Only reschedule from real numbers (not while loading or after a failed load).
    if (loading || !data) {
      return undefined;
    }

    // Orders refresh often; reschedule once things settle.
    const timer = window.setTimeout(() => {
      scheduleDuesReminder({ enabled: reminderEnabled, time: reminderTime, count, total }).catch((error) =>
        console.warn("Reminder not scheduled", error),
      );
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [loading, data, reminderEnabled, reminderTime, count, total, bump]);

  useEffect(() => onReminderTap((route) => router.push(route)), [router]);

  return null;
}
