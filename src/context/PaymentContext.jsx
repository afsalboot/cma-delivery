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

export const PaymentProvider = ({ children }) => {
  const [loading, setLoading] = useState(false);
  const { loadDashboard } = useDashboard();
  const { loadDeliveries } = useDeliveries();

  const refreshAppData = async () => {
    await Promise.all([
      loadDeliveries(),
      loadDashboard(),
    ]);
  };

  const handleReceivePayment = async (payload) => {
    try {
      setLoading(true);

      const response = await receivePayment(payload);

      await refreshAppData();

      return response;
    } finally {
      setLoading(false);
    }
  };

  const handleMarkCredit = async (deliveryId, payload = {}) => {
    try {
      setLoading(true);

      const response = await markCredit(deliveryId, payload);

      await refreshAppData();

      return response;
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCustomerCredit = async (payload) => {
    try {
      setLoading(true);

      const response = await createCustomerCredit(payload);

      await refreshAppData();

      return response;
    } finally {
      setLoading(false);
    }
  };

  const handleUseCustomerCredit = async (payload) => {
    try {
      setLoading(true);

      const response = await applyCustomerCredit(payload);

      await refreshAppData();

      return response;
    } finally {
      setLoading(false);
    }
  };

  const handleSettleCustomerCredit = async (payload) => {
    try {
      setLoading(true);

      const response = await settleCustomerCredit(payload);

      await refreshAppData();

      return response;
    } finally {
      setLoading(false);
    }
  };

  // "Pay all": one payment for several open orders of one customer.
  const handlePayAll = async (payload) => {
    try {
      setLoading(true);

      const response = await payAll(payload);

      await refreshAppData();

      return response;
    } finally {
      setLoading(false);
    }
  };

  // Mass payment: many orders, any customers, paid in full.
  const handleMassPay = async (payload) => {
    try {
      setLoading(true);

      const response = await massPay(payload);

      await refreshAppData();

      return response;
    } finally {
      setLoading(false);
    }
  };

  // "Give back all": closes the change owed on each order, one after another.
  const handleGiveBackAll = async ({ customerId, orders }) => {
    try {
      setLoading(true);

      for (const order of orders) {
        await settleCustomerCredit({
          customerId,
          deliveryId: order._id,
          amount: Number(order.customerCredit || 0),
        });
      }
    } finally {
      await refreshAppData();
      setLoading(false);
    }
  };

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
