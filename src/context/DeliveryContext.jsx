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
import { enqueue, getOutboxJobs, isNetworkError, newId } from "@/utils/outbox";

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

// Orders saved offline and not uploaded yet stay in the list.
const withWaitingOrders = (list) => {
  const waiting = getOutboxJobs()
    .filter((job) => job.kind === "delivery" && !list.some((order) => order._id === job.body.clientId))
    .map((job) => offlineOrder(job.body));

  return waiting.length ? [...waiting, ...list].sort((a, b) => orderTime(b) - orderTime(a)) : list;
};

// Deleted with "Undo" still possible: hidden from lists, not deleted on the
// server yet. A refresh in those seconds must not bring them back.
const hiddenOrderIds = new Set();
const hiddenCustomerIds = new Set();

const isHidden = (order) => hiddenOrderIds.has(order._id) || hiddenCustomerIds.has(order.customer?._id);

const fetchAllDeliveries = async () =>
  withWaitingOrders(((await getDeliveries()).data || []).filter((order) => !isHidden(order)));

/**
 * Hide orders (by id) or a customer with all their orders from every list now.
 * @returns restore() that puts them back.
 */
export const hideFromLists = ({ orderIds = [], customerId = null } = {}) => {
  orderIds.forEach((id) => hiddenOrderIds.add(id));
  if (customerId) hiddenCustomerIds.add(customerId);

  const removedOrders = (getQueryData(DELIVERIES_KEY) || []).filter(isHidden);
  const removedCustomer = customerId ? (getQueryData("customers") || []).find((item) => item._id === customerId) : null;

  if (removedOrders.length && getQueryData(DELIVERIES_KEY)) {
    setQueryData(DELIVERIES_KEY, (current) => current.filter((order) => !isHidden(order)));
  }

  if (removedCustomer) {
    setQueryData("customers", (current) => current.filter((item) => item._id !== customerId));
  }

  return () => {
    orderIds.forEach((id) => hiddenOrderIds.delete(id));
    if (customerId) hiddenCustomerIds.delete(customerId);

    if (removedOrders.length && getQueryData(DELIVERIES_KEY)) {
      setQueryData(DELIVERIES_KEY, (current) =>
        [...removedOrders.filter((order) => !current.some((item) => item._id === order._id)), ...current].sort(
          (a, b) => orderTime(b) - orderTime(a),
        ),
      );
    }

    if (removedCustomer && getQueryData("customers")) {
      setQueryData("customers", (current) =>
        current.some((item) => item._id === customerId) ? current : [removedCustomer, ...current],
      );
    }
  };
};

/** After the server delete: stop hiding (the server no longer has them). */
export const forgetHidden = ({ orderIds = [], customerId = null } = {}) => {
  orderIds.forEach((id) => hiddenOrderIds.delete(id));
  if (customerId) hiddenCustomerIds.delete(customerId);
};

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

// Without internet, fall back to the copy in the saved orders list.
const getDeliveryById = async (id) => {
  try {
    return (await getDelivery(id)).data;
  } catch (error) {
    const saved = (getQueryData(DELIVERIES_KEY) || []).find((order) => order._id === id);

    if (saved && isNetworkError(error)) {
      return saved;
    }

    throw error;
  }
};

// The order as the app shows it until it has been uploaded.
const offlineOrder = (body) => {
  const now = body.savedAt;

  return {
    _id: body.clientId,
    invoiceNumber: "Waiting for internet",
    customer: {
      _id: body.customerId || `offline:${body.clientId}`,
      name: body.customerName,
      phone: body.phone || null,
      place: body.place,
      totalCredit: 0,
    },
    place: body.place,
    items: body.items || [],
    totalAmount: Number(body.totalAmount || 0),
    paidAmount: 0,
    creditAmount: 0,
    customerCredit: 0,
    changeGiven: 0,
    paymentStatus: "PENDING",
    paymentMethod: null,
    deliveryDate: now,
    createdAt: now,
    updatedAt: now,
    offline: true,
  };
};

const showOrder = (order) => {
  setQueryData(`delivery:${order._id}`, order);

  if (getQueryData(DELIVERIES_KEY)) {
    setQueryData(DELIVERIES_KEY, (current) =>
      [order, ...current.filter((item) => item._id !== order._id)].sort((a, b) => orderTime(b) - orderTime(a)),
    );
  }
};

/**
 * Save a new order. Without internet it is kept on the phone and uploaded
 * later (returned with `offline: true`); the id made here stops a retry from
 * creating it twice.
 */
const addDelivery = async (payload) => {
  const body = { ...payload, clientId: payload.clientId || newId(), savedAt: new Date().toISOString() };
  let created;

  try {
    created = (await createDelivery(body)).data;
  } catch (error) {
    if (!isNetworkError(error)) {
      throw error;
    }

    enqueue({
      kind: "delivery",
      url: "/deliveries",
      body,
      deliveryId: body.clientId,
      label: `New order · ${body.customerName || "Customer"} · ₹${Number(body.totalAmount || 0)}`,
    });
    created = offlineOrder(body);
  }

  if (created?._id) {
    showOrder(created);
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
  const { data, error, loading, refetch } = useQuery(DELIVERIES_KEY, fetchAllDeliveries, {
    staleTime: 4000,
    refetchInterval: AUTO_REFRESH_INTERVAL_MS,
  });

  return {
    ...actions,
    // Not loaded (e.g. no internet): still show orders waiting to upload.
    deliveries: data || withWaitingOrders([]),
    loading,
    // Couldn't load and nothing saved on the phone to show instead.
    loadError: !data && error ? error : null,
    loadDeliveries: refetch,
  };
};
