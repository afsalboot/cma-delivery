"use client";

import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";

import { useDeliveries } from "@/context/DeliveryContext";
import { getCustomerDues } from "@/utils/dues";
import { onReminderTap, scheduleDuesReminder } from "@/utils/duesReminder";
import { useShopSettings } from "@/utils/shopSettings";

// Keeps the evening "Tell the shop" reminder up to date with the current dues,
// and opens the summary when the reminder is tapped. Renders nothing.
export default function ReminderScheduler() {
  const router = useRouter();
  const { deliveries, loading } = useDeliveries();
  const { reminderEnabled, reminderTime } = useShopSettings();

  const { count, total } = useMemo(() => {
    const dues = getCustomerDues(deliveries);
    return { count: dues.length, total: dues.reduce((sum, row) => sum + row.due, 0) };
  }, [deliveries]);

  useEffect(() => {
    if (loading) {
      return undefined;
    }

    // Orders refresh often; reschedule once things settle.
    const timer = window.setTimeout(() => {
      scheduleDuesReminder({ enabled: reminderEnabled, time: reminderTime, count, total }).catch((error) =>
        console.warn("Reminder not scheduled", error),
      );
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [loading, reminderEnabled, reminderTime, count, total]);

  useEffect(() => onReminderTap((route) => router.push(route)), [router]);

  return null;
}
