import { customers, deliveries, transactions } from "../db";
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
  } else if (paidAmount < totalAmount) {
    delivery.paymentStatus = "PARTIAL";
  } else {
    delivery.paymentStatus = "PAID";
  }
};

const loadDeliveryAndCustomer = async (deliveryId, customerId = null) => {
  const delivery = await deliveries.findById(deliveryId);

  if (!delivery) {
    throw new Error("Delivery not found");
  }

  const customer = await customers.findById(customerId || delivery.customer);

  if (!customer) {
    throw new Error("Customer not found");
  }

  return { delivery, customer };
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
  const { delivery, customer } = await loadDeliveryAndCustomer(deliveryId);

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
    await transactions.create(
      [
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
      ].filter(Boolean),
    );
  } else {
    await transactions.create({
      delivery: delivery._id,
      customer: customer._id,
      amount: Number(amount || 0),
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

  const savedDelivery = await deliveries.save(delivery);
  await recalculateCustomerBalances(customer._id);

  return savedDelivery;
};

export const addCustomerCreditService = async ({
  deliveryId,
  paidAmount,
  method,
  roundedTotalAmount = null,
}) => {
  const { delivery, customer } = await loadDeliveryAndCustomer(deliveryId);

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

  await transactions.create([
    {
      delivery: delivery._id,
      customer: customer._id,
      amount: Number(paidAmount || 0),
      method,
      type: "PAYMENT",
      notes: `Received INR ${paidAmount}. Created INR ${extra} customer credit.`,
    },
    {
      delivery: delivery._id,
      customer: customer._id,
      amount: extra,
      method: "CREDIT",
      type: "CUSTOMER_CREDIT",
      notes: "Customer advance balance created",
    },
  ]);

  await syncShopCreditTransaction({
    delivery,
    customer,
    amount: 0,
  });

  const savedDelivery = await deliveries.save(delivery);
  await recalculateCustomerBalances(customer._id);

  return savedDelivery;
};

export const customerCreditService = async ({
  customerId,
  deliveryId,
  amount,
  roundedTotalAmount = null,
}) => {
  const { delivery, customer } = await loadDeliveryAndCustomer(
    deliveryId,
    customerId,
  );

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

  await transactions.create({
    delivery: delivery._id,
    customer: customer._id,
    amount: Number(amount || 0),
    method: "CREDIT",
    type: "CUSTOMER_CREDIT",
    notes: "Customer credit used",
  });

  await syncShopCreditTransaction({
    delivery,
    customer,
    amount: delivery.creditAmount,
  });

  const savedDelivery = await deliveries.save(delivery);
  const updatedCustomer = await recalculateCustomerBalances(customer._id);

  return {
    customer: updatedCustomer || customer,
    delivery: savedDelivery,
  };
};

export const settleCustomerCreditService = async ({
  customerId,
  deliveryId,
  amount,
}) => {
  const { delivery, customer } = await loadDeliveryAndCustomer(
    deliveryId,
    customerId,
  );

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

  await transactions.create({
    delivery: delivery._id,
    customer: customer._id,
    amount: settleAmount,
    method: "CASH",
    type: "CHANGE_GIVEN",
    notes: "Customer credit settled and closed",
  });

  const savedDelivery = await deliveries.save(delivery);
  const updatedCustomer = await recalculateCustomerBalances(customer._id);

  return {
    customer: updatedCustomer || customer,
    delivery: savedDelivery,
    settledAmount: settleAmount,
  };
};

export const markCreditService = async (
  deliveryId,
  roundedTotalAmount = null,
) => {
  const { delivery, customer } = await loadDeliveryAndCustomer(deliveryId);

  applyRoundedTotal(delivery, roundedTotalAmount);

  delivery.paidAmount = 0;
  delivery.creditAmount = delivery.totalAmount;
  delivery.paymentMethod = "SHOP_CREDIT";
  delivery.paymentStatus = "PENDING";

  await syncShopCreditTransaction({
    delivery,
    customer,
    amount: delivery.creditAmount,
  });

  const savedDelivery = await deliveries.save(delivery);
  await recalculateCustomerBalances(customer._id);

  return savedDelivery;
};
