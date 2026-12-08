"use client";

import { useEffect } from "react";

import {
  getDeliveries,
  getDelivery,
  createDelivery,
  updateDelivery,
  deleteDelivery,
} from "@/service/deliveryApi";
import {
  clearQueries,
  getQueryData,
  invalidateQueries,
  setQueryData,
  useQuery,
} from "@/utils/queryCache";

// Orders. The full list is loaded only by screens that show it (orders,
// order details) — not on every page. Changes are applied from the server's
// reply; the list isn't downloaded again after each save.

export const DELIVERIES_KEY = "deliveries";

const AUTO_REFRESH_INTERVAL_MS = 15000;

const orderTime = (order) => new Date(order.deliveryDate || order.createdAt || 0).getTime();

// Server replies without the customer join carry only the customer id; keep
// the full customer object we already have in that case.
const mergeOrder = (current, updated) => ({
  ...current,
  ...updated,
  customer:
    updated.customer && typeof updated.customer === "object"
      ? updated.customer
      : current?.customer ?? updated.customer,
});

/** Totals that depend on orders (Home, dues, summary, customers) are stale. */
export const markOrderTotalsStale = () => invalidateQueries("dashboard", "dues", "cash", "customers", "customer:", "accounts:");

const fetchAllDeliveries = async () => (await getDeliveries()).data || [];

/** Apply orders returned by the server right away (payments, edits). */
export const patchDeliveries = (updated = []) => {
  const list = updated.filter((order) => order?._id);

  list.forEach((order) => {
    if (getQueryData(`delivery:${order._id}`)) {
      setQueryData(`delivery:${order._id}`, (current) => mergeOrder(current, order));
    }
  });

  if (list.length === 0 || !getQueryData(DELIVERIES_KEY)) {
    return;
  }

  const byId = new Map(list.map((order) => [order._id, order]));

  setQueryData(DELIVERIES_KEY, (current) =>
    current.map((order) => (byId.has(order._id) ? mergeOrder(order, byId.get(order._id)) : order)),
  );
};

/** Refresh the list if a screen is showing it (otherwise on next visit). */
export const loadDeliveries = () => invalidateQueries(DELIVERIES_KEY, "delivery:");

const getDeliveryById = async (id) => (await getDelivery(id)).data;

const addDelivery = async (payload) => {
  const created = (await createDelivery(payload)).data;

  if (created?._id && getQueryData(DELIVERIES_KEY)) {
    setQueryData(DELIVERIES_KEY, (current) =>
      [created, ...current.filter((order) => order._id !== created._id)].sort((a, b) => orderTime(b) - orderTime(a)),
    );
  }

  markOrderTotalsStale();

  return created;
};

const editDelivery = async (id, payload) => {
  const updated = (await updateDelivery(id, payload)).data;

  patchDeliveries([updated]);
  markOrderTotalsStale();

  return updated;
};

const removeDelivery = async (id) => {
  await deleteDelivery(id);

  if (getQueryData(DELIVERIES_KEY)) {
    setQueryData(DELIVERIES_KEY, (current) => current.filter((order) => order._id !== id));
  }

  setQueryData(`delivery:${id}`, undefined);

  markOrderTotalsStale();
};

const actions = {
  loadDeliveries,
  patchDeliveries,
  getDeliveryById,
  addDelivery,
  editDelivery,
  removeDelivery,
};

// Kept so the app tree stays the same; clears cached data on logout.
export const DeliveryProvider = ({ children }) => {
  useEffect(() => clearQueries, []);

  return children;
};

/** Save / edit / delete orders without loading the order list. */
export const useDeliveryActions = () => actions;

/**
 * One order. Shows it from the loaded list straight away when there is one,
 * and loads just that order from the server (not the whole list).
 */
export const useDelivery = (id) => {
  const key = id ? `delivery:${id}` : null;
  const { data, error, loading } = useQuery(key, () => getDeliveryById(id), {
    staleTime: 4000,
    refetchInterval: AUTO_REFRESH_INTERVAL_MS,
  });
  const fromList = getQueryData(DELIVERIES_KEY)?.find((order) => order._id === id);
  const delivery = data ?? fromList ?? null;

  return { delivery, loading: loading && !delivery, notFound: Boolean(error) && !delivery };
};

/** The full order list (loads it, keeps it fresh while the screen is open). */
export const useDeliveries = () => {
  const { data, loading, refetch } = useQuery(DELIVERIES_KEY, fetchAllDeliveries, {
    staleTime: 4000,
    refetchInterval: AUTO_REFRESH_INTERVAL_MS,
  });

  return {
    ...actions,
    deliveries: data || [],
    loading,
    loadDeliveries: refetch,
  };
};
