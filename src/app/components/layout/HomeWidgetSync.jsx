"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";

import { updateHomeWidget } from "@/service/homeWidget";
import { useHotelsList } from "@/utils/hotelQueries";

// Keeps the home screen widget in step with the hotels list: it refetches when
// the app opens or comes back, and after any bill or payment (invalidateHotels).
function Sync() {
  const { data } = useHotelsList();

  useEffect(() => {
    if (data) updateHomeWidget(data);
  }, [data]);

  return null;
}

export default function HomeWidgetSync() {
  // Only the Android app has the widget; the browser skips the fetch.
  return Capacitor.isNativePlatform() ? <Sync /> : null;
}
