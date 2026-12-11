"use client";

import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";

import { getCashSummary } from "@/service/cashApi";
import { updateHomeWidgets } from "@/service/homeWidget";
import { useQuery } from "@/utils/queryCache";

const todayRange = () => {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  const to = new Date(from);
  to.setDate(to.getDate() + 1);
  return { from, to };
};

// Keeps the home screen widgets in step: today's cash summary is refetched
// when the app opens or comes back, and after any order or payment (those mark
// "cash" data stale). Keyed by date, so a new day starts fresh.
function Sync() {
  const [{ from, to }] = useState(todayRange);
  const { data } = useQuery(`cash:widget:${from.toDateString()}`, () => getCashSummary(from, to), { staleTime: 15000 });

  useEffect(() => {
    if (data) updateHomeWidgets(data);
  }, [data]);

  return null;
}

export default function HomeWidgetSync() {
  // Only the Android app has widgets; the browser skips the fetch.
  return Capacitor.isNativePlatform() ? <Sync /> : null;
}
