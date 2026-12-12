"use client";

import { useSyncExternalStore } from "react";

import { listPayments, onPaymentsChange } from "@/utils/incomingPayments";

// Caught GPay / bank payments (src/utils/incomingPayments.js), kept up to date.
let cache = { raw: null, items: [] };

const snapshot = () => {
  const raw = typeof window === "undefined" ? "[]" : localStorage.getItem("cma.incomingPayments") || "[]";
  if (raw !== cache.raw) cache = { raw, items: listPayments() };
  return cache.items;
};

const EMPTY = [];

export const usePayments = () => useSyncExternalStore(onPaymentsChange, snapshot, () => EMPTY);

export const usePendingPayments = () => usePayments().filter((item) => item.status === "pending");
