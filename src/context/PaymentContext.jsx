"use client";

import {
  applyCustomerCredit,
  createCustomerCredit,
  markCredit,
  payAll,
  massPay,
  receivePayment,
  settleCustomerCredit,
} from "@/service/paymentApi";
import { useDashboard } from "@/context/DashboardContext";
import { useDeliveries } from "@/context/DeliveryContext";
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
  const { loadDashboard } = useDashboard();
  const { loadDeliveries, patchDeliveries } = useDeliveries();

  // Full refresh of orders + dashboard. Never awaited by buttons: the screen
  // is patched from the server's reply first, then this catches up quietly.
  const refreshAppData = () =>
    Promise.all([loadDeliveries(), loadDashboard()]).catch((error) =>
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

  const handleReceivePayment = (payload) => run(() => receivePayment(payload));
  const handleMarkCredit = (deliveryId, payload = {}) => run(() => markCredit(deliveryId, payload));
  const handleCreateCustomerCredit = (payload) => run(() => createCustomerCredit(payload));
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
  }) => {
    if (method === "SHOP_CREDIT") {
      return handleMarkCredit(deliveryId, { roundedTotalAmount });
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
