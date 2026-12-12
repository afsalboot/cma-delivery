"use client";

import { useEffect } from "react";

import { getShop } from "@/service/settingsApi";
import { applyCachedShop, applyShop } from "@/utils/shop";

// Fetches the shop details from Settings once the app starts, so bills, QR
// codes and messages use them. Until then the last saved copy is used.
export default function ShopLoader() {
  useEffect(() => {
    // After the first draw, so the page matches what the server drew.
    applyCachedShop();
    getShop()
      .then(applyShop)
      .catch(() => {});
  }, []);

  return null;
}
