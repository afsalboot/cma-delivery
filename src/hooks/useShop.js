"use client";

import { useSyncExternalStore } from "react";

import { SHOP, shopVersion, subscribeShop } from "@/utils/shop";

/** The shop details from Settings; re-renders when they change. */
export const useShop = () => {
  useSyncExternalStore(subscribeShop, shopVersion, () => 0);
  return SHOP;
};
