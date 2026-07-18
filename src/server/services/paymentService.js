import Delivery from "../models/Delivery";
import Customer from "../models/Customer";
import Transaction from "../models/Transaction";
import {
  consumeCustomerCreditBalance,
  recalculateCustomerBalances,
} from "./customerBalanceService";
import { syncShopCreditTransaction } from "./creditSyncService";

const applyRoundedTotal = (delivery, roundedTotalAmount) => {
  const nextTotalAmount = Number(roundedTotalAmount || 0);

  if (nextTotalAmount > 0) {
    delivery.totalAmount = nextTotalAmount;
  }
};

const syncDeliveryPaymentState = (delivery) => {
  const paidAmount = Number(delivery.paidAmount || 0);
  const totalAmount = Number(delivery.totalAmount || 0);

  delivery.creditAmount = Math.max(0, totalAmount - paidAmount);

  if (paidAmount <= 0) {
    delivery.paymentStatus = "PENDING";
    delivery.isDelivered = false;
  } else if (paidAmount < totalAmount) {
    delivery.paymentStatus = "PARTIAL";
    delivery.isDelivered = false;
  } else {
    delivery.paymentStatus = "PAID";
    delivery.isDelivered = true;
  }
};

export const receivePaymentService = async ({
  deliveryId,
  amount,
  method,
  cashAmount = 0,
  gpayAmount = 0,
  changeGiven = 0,
  roundedTotalAmount = null,
}) => {
  const delivery = await Delivery.findById(deliveryId);

  if (!delivery) {
    throw new Error("Delivery not found");
  }

  const customer = await Customer.findById(delivery.customer);

  if (!customer) {
    throw new Error("Customer not found");
  }

  applyRoundedTotal(delivery, roundedTotalAmount);

  delivery.paidAmount = Number(delivery.paidAmount || 0) + Number(amount || 0);
  delivery.paymentMethod = method;
  delivery.changeGiven = Math.max(0, Number(changeGiven || 0));

  syncDeliveryPaymentState(delivery);

  const paymentNotes =
    delivery.changeGiven > 0 ? `Give change ${delivery.changeGiven}` : "";
  const splitCashAmount = Number(cashAmount || 0);
  const splitGpayAmount = Number(gpayAmount || 0);
  const hasSplitPayment =
    method === "MIXED" && (splitCashAmount > 0 || splitGpayAmount > 0);

  if (hasSplitPayment) {
    const splitTransactions = [
      splitCashAmount > 0
        ? {
            delivery: delivery._id,
            customer: customer._id,
            amount: splitCashAmount,
            method: "CASH",
            type: "PAYMENT",
            notes: paymentNotes || "Split payment: cash",
          }
        : null,
      splitGpayAmount > 0
        ? {
            delivery: delivery._id,
            customer: customer._id,
            amount: splitGpayAmount,
            method: "GPAY",
            type: "PAYMENT",
            notes: paymentNotes || "Split payment: GPay",
          }
        : null,
    ].filter(Boolean);

    await Transaction.create(splitTransactions);
  } else {
    await Transaction.create({
      delivery: delivery._id,
      customer: customer._id,
      amount,
      method,
      type: "PAYMENT",
      notes: paymentNotes,
    });
  }

  await syncShopCreditTransaction({
    delivery,
    customer,
    amount: delivery.creditAmount,
  });

  await delivery.save();
  await recalculateCustomerBalances(customer._id);

  return delivery;
};

export const addCustomerCreditService = async ({
  deliveryId,
  paidAmount,
  method,
  roundedTotalAmount = null,
}) => {
  const delivery = await Delivery.findById(deliveryId);

  if (!delivery) {
    throw new Error("Delivery not found");
  }

  const customer = await Customer.findById(delivery.customer);

  if (!customer) {
    throw new Error("Customer not found");
  }

  applyRoundedTotal(delivery, roundedTotalAmount);

  const extra = Number(paidAmount || 0) - Number(delivery.totalAmount || 0);

  if (extra <= 0) {
    throw new Error("No customer credit created");
  }

  delivery.paidAmount = Number(paidAmount || 0);
  delivery.customerCredit = extra;
  delivery.creditAmount = 0;
  delivery.paymentStatus = "PAID";
  delivery.paymentMethod = method;
  delivery.isDelivered = true;

  await Transaction.create({
    delivery: delivery._id,
    customer: customer._id,
    amount: paidAmount,
    method,
    type: "PAYMENT",
    notes: `Received INR ${paidAmount}. Created INR ${extra} customer credit.`,
  });

  await Transaction.create({
    delivery: delivery._id,
    customer: customer._id,
    amount: extra,
    method: "CREDIT",
    type: "CUSTOMER_CREDIT",
    notes: "Customer advance balance created",
  });

  await syncShopCreditTransaction({
    delivery,
    customer,
    amount: 0,
  });

  await delivery.save();
  await recalculateCustomerBalances(customer._id);

  return delivery;
};

export const customerCreditService = async ({
  customerId,
  deliveryId,
  amount,
  roundedTotalAmount = null,
}) => {
  const customer = await Customer.findById(customerId);

  if (!customer) {
    throw new Error("Customer not found");
  }

  const delivery = await Delivery.findById(deliveryId);

  if (!delivery) {
    throw new Error("Delivery not found");
  }

  const currentCustomer = await recalculateCustomerBalances(customer._id);
  const availableCredit = Number(
    currentCustomer?.customerCreditBalance || customer.customerCreditBalance || 0,
  );

  if (availableCredit < amount) {
    throw new Error("Insufficient customer credit");
  }

  applyRoundedTotal(delivery, roundedTotalAmount);

  await consumeCustomerCreditBalance(customer._id, amount, delivery._id);

  delivery.paidAmount = Number(delivery.paidAmount || 0) + Number(amount || 0);
  delivery.paymentMethod = "CUSTOMER_CREDIT";

  syncDeliveryPaymentState(delivery);

  await Transaction.create({
    delivery: delivery._id,
    customer: customer._id,
    amount,
    method: "CREDIT",
    type: "CUSTOMER_CREDIT",
    notes: "Customer credit used",
  });

  await syncShopCreditTransaction({
    delivery,
    customer,
    amount: delivery.creditAmount,
  });

  await delivery.save();
  const updatedCustomer = await recalculateCustomerBalances(customer._id);

  return {
    customer: updatedCustomer || customer,
    delivery,
  };
};

export const settleCustomerCreditService = async ({
  customerId,
  deliveryId,
  amount,
}) => {
  const customer = await Customer.findById(customerId);

  if (!customer) {
    throw new Error("Customer not found");
  }

  const delivery = await Delivery.findById(deliveryId);

  if (!delivery) {
    throw new Error("Delivery not found");
  }

  const currentCustomer = await recalculateCustomerBalances(customer._id);
  const deliveryCustomerCredit = Number(delivery.customerCredit || 0);
  const availableBalance = Number(
    currentCustomer?.customerCreditBalance || customer.customerCreditBalance || 0,
  );
  const settleAmount = Number(amount || deliveryCustomerCredit);

  if (deliveryCustomerCredit <= 0) {
    throw new Error("No customer credit available for this order");
  }

  if (availableBalance <= 0) {
    throw new Error("No customer credit available");
  }

  if (settleAmount <= 0) {
    throw new Error("Invalid settle amount");
  }

  if (settleAmount > deliveryCustomerCredit) {
    throw new Error("Settle amount exceeds order customer credit");
  }

  if (settleAmount > availableBalance) {
    throw new Error("Settle amount exceeds customer credit balance");
  }

  delivery.customerCredit = Math.max(0, deliveryCustomerCredit - settleAmount);

  await Transaction.create({
    delivery: delivery._id,
    customer: customer._id,
    amount: settleAmount,
    method: "CASH",
    type: "CHANGE_GIVEN",
    notes: "Customer credit settled and closed",
  });

  await delivery.save();
  const updatedCustomer = await recalculateCustomerBalances(customer._id);

  return {
    customer: updatedCustomer || customer,
    delivery,
    settledAmount: settleAmount,
  };
};

export const markCreditService = async (deliveryId, roundedTotalAmount = null) => {
  const delivery = await Delivery.findById(deliveryId);

  if (!delivery) {
    throw new Error("Delivery not found");
  }

  const customer = await Customer.findById(delivery.customer);

  if (!customer) {
    throw new Error("Customer not found");
  }

  applyRoundedTotal(delivery, roundedTotalAmount);

  delivery.paidAmount = 0;
  delivery.creditAmount = delivery.totalAmount;
  delivery.paymentMethod = "SHOP_CREDIT";
  delivery.paymentStatus = "PENDING";
  delivery.isDelivered = false;

  await syncShopCreditTransaction({
    delivery,
    customer,
    amount: delivery.creditAmount,
  });

  await delivery.save();
  await recalculateCustomerBalances(customer._id);

  return delivery;
};
