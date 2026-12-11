"use client";

import {
  applyCustomerCredit,
  createCustomerCredit,
  markCredit,
  markGpayLater,
  payAll,
  massPay,
  receivePayment,
  settleCustomerCredit,
} from "@/service/paymentApi";
import { DELIVERIES_KEY, loadDeliveries, markOrderTotalsStale, patchDeliveries } from "@/context/DeliveryContext";
import { enqueue, isNetworkError, newId } from "@/utils/outbox";
import { getQueryData } from "@/utils/queryCache";

// The order as last shown (detail screen or the orders list).
const findOrder = (id) =>
  getQueryData(`delivery:${id}`) || (getQueryData(DELIVERIES_KEY) || []).find((order) => order._id === id) || null;
import { createContext, useContext, useState } from "react";

const PaymentContext = createContext(null);

// Orders inside a payment API reply: a delivery, { delivery }, or { deliveries }.
const ordersIn = (response) => {
  const data = response?.data;

  if (!data) return [];
  if (Array.isArray(data.deliveries)) return data.deliveries;
  if (data.delivery?._id) return [data.delivery];
  if (data._id) return [data];

  return [];
};

export const PaymentProvider = ({ children }) => {
  const [loading, setLoading] = useState(false);
  // Never awaited by buttons: the screen is patched from the server's reply
  // first; lists and totals on screen then catch up quietly (others refresh
  // on their next visit).
  const refreshAppData = () =>
    Promise.all([loadDeliveries(), markOrderTotalsStale()]).catch((error) =>
      console.error("Refresh after payment failed", error),
    );

  // Run one payment API call: button stays busy only for the call itself.
  const run = async (call) => {
    try {
      setLoading(true);

      const response = await call();

      patchDeliveries(ordersIn(response));
      refreshAppData();

      return response;
    } finally {
      setLoading(false);
    }
  };

  // Without internet: keep the payment on the phone, show it on the order now,
  // upload later. `requestId` lets the server apply it only once.
  const runOrQueue = async ({ url, body, call, label, patch }) => {
    const withId = { ...body, requestId: body.requestId || newId() };

    try {
      return await run(() => call(withId));
    } catch (error) {
      if (!isNetworkError(error)) {
        throw error;
      }

      const order = findOrder(withId.deliveryId);
      enqueue({ kind: "payment", url, body: withId, deliveryId: withId.deliveryId, label: `${label} · ${order?.customer?.name || "order"}` });

      if (order) {
        patchDeliveries([{ ...order, ...patch(order), offline: true }]);
      }

      return { offline: true };
    }
  };

  const handleReceivePayment = (payload) =>
    runOrQueue({
      url: "/payments",
      body: payload,
      call: receivePayment,
      label: `Payment ₹${Number(payload.amount || 0)}`,
      patch: (order) => {
        const paidAmount = Number(order.paidAmount || 0) + Number(payload.amount || 0);
        const total = Number(payload.roundedTotalAmount || order.totalAmount || 0);
        return {
          paidAmount,
          changeGiven: Number(payload.changeGiven || 0),
          paymentMethod: payload.method,
          paymentStatus: paidAmount >= total ? "PAID" : "PARTIAL",
        };
      },
    });

  const handleMarkCredit = (deliveryId, payload = {}) =>
    runOrQueue({
      url: "/payments/credit",
      body: { deliveryId, ...payload },
      call: ({ deliveryId: id, ...rest }) => markCredit(id, rest),
      label: "Pay later",
      patch: (order) => ({
        paymentMethod: "SHOP_CREDIT",
        payLaterVia: null,
        creditAmount: Math.max(0, Number(order.totalAmount || 0) - Number(order.paidAmount || 0)),
      }),
    });

  const handleMarkGpayLater = (deliveryId, payload = {}) =>
    runOrQueue({
      url: "/payments/gpay-later",
      body: { deliveryId, ...payload },
      call: ({ deliveryId: id, ...rest }) => markGpayLater(id, rest),
      label: "GPay later",
      patch: (order) => ({
        payLaterVia: "GPAY",
        ...(payload.phone && order.customer && typeof order.customer === "object"
          ? { customer: { ...order.customer, phone: order.customer.phone || payload.phone } }
          : {}),
        ...(Number(order.paidAmount || 0) > 0 ? {} : { paymentMethod: null, creditAmount: 0 }),
      }),
    });

  const handleCreateCustomerCredit = (payload) =>
    runOrQueue({
      url: "/payments/customer-credit",
      body: payload,
      call: createCustomerCredit,
      label: `Payment ₹${Number(payload.paidAmount || 0)}`,
      patch: (order) => ({
        paidAmount: Number(order.totalAmount || 0),
        customerCredit: Math.max(0, Number(payload.paidAmount || 0) - Number(order.totalAmount || 0)),
        paymentMethod: payload.method,
        paymentStatus: "PAID",
      }),
    });
  const handleUseCustomerCredit = (payload) => run(() => applyCustomerCredit(payload));
  const handleSettleCustomerCredit = (payload) => run(() => settleCustomerCredit(payload));

  // "Pay all": one payment for several open orders of one customer.
  const handlePayAll = (payload) => run(() => payAll(payload));

  // Mass payment: many orders, any customers, paid in full.
  const handleMassPay = (payload) => run(() => massPay(payload));

  // "Give back all": closes the change owed on each order. One at a time,
  // because each check reads the customer's remaining balance.
  const handleGiveBackAll = ({ customerId, orders }) =>
    run(async () => {
      const settled = [];

      for (const order of orders) {
        const response = await settleCustomerCredit({
          customerId,
          deliveryId: order._id,
          amount: Number(order.customerCredit || 0),
        });

        settled.push(...ordersIn(response));
      }

      return { data: { deliveries: settled } };
    });

  // Turns the PaymentModal result into the right API call.
  const submitPayment = async ({
    deliveryId,
    customerId,
    method,
    receivedAmount,
    totalAmount,
    extraAction,
    creditAmount,
    cashAmount,
    gpayAmount,
    roundedTotalAmount,
    phone,
  }) => {
    if (method === "SHOP_CREDIT") {
      return handleMarkCredit(deliveryId, { roundedTotalAmount });
    }

    if (method === "GPAY_LATER") {
      return handleMarkGpayLater(deliveryId, { roundedTotalAmount, ...(phone ? { phone } : {}) });
    }

    if (method === "CUSTOMER_CREDIT") {
      return handleUseCustomerCredit({
        customerId,
        deliveryId,
        amount: creditAmount,
        roundedTotalAmount,
      });
    }

    if (receivedAmount <= totalAmount) {
      return handleReceivePayment({
        deliveryId,
        amount: receivedAmount,
        method,
        cashAmount,
        gpayAmount,
        roundedTotalAmount,
      });
    }

    if (extraAction === "CHANGE") {
      return handleReceivePayment({
        deliveryId,
        amount: totalAmount,
        method,
        cashAmount,
        gpayAmount,
        changeGiven: receivedAmount - totalAmount,
        roundedTotalAmount,
      });
    }

    return handleCreateCustomerCredit({
      deliveryId,
      paidAmount: receivedAmount,
      method,
      cashAmount,
      gpayAmount,
      roundedTotalAmount,
    });
  };

  return (
    <PaymentContext.Provider
      value={{
        loading,
        receivePayment: handleReceivePayment,
        markCredit: handleMarkCredit,
        markGpayLater: handleMarkGpayLater,
        createCustomerCredit: handleCreateCustomerCredit,
        applyCustomerCredit: handleUseCustomerCredit,
        settleCustomerCredit: handleSettleCustomerCredit,
        payAll: handlePayAll,
        massPay: handleMassPay,
        giveBackAll: handleGiveBackAll,
        submitPayment,
      }}
    >
      {children}
    </PaymentContext.Provider>
  );
};

export const usePayment = () => {
  const context = useContext(PaymentContext);

  if (!context) {
    throw new Error("usePayment must be used within PaymentProvider");
  }

  return context;
};
