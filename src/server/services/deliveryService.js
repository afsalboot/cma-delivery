import { customers, deliveries, ilikeAny, transactions } from "../db";
import generateInvoiceNumber from "../utils/generateInvoice";
import { recalculateCustomerBalances } from "./customerBalanceService";
import { syncShopCreditTransaction } from "./creditSyncService";
import { findExistingCustomer } from "./customerService";

const toNumber = (value) => Number(value || 0);

const normalizeText = (value) =>
  String(value || "").trim().toLowerCase().replace(/\s+/g, " ");

const normalizeItems = (items = []) => {
  return items
    .map((item) => {
      const kg = toNumber(item.kg);
      const quantity = Math.max(1, toNumber(item.quantity) || 1);
      const pricePerKg = toNumber(item.pricePerKg);
      const cuttingCharge = toNumber(item.cuttingCharge);
      const deliveryCharge = toNumber(item.deliveryCharge);
      const amount =
        toNumber(item.amount) ||
        kg * pricePerKg * quantity + cuttingCharge + deliveryCharge;

      return {
        name: item.name?.trim() || "Chicken",
        kg,
        quantity,
        pricePerKg,
        cuttingCharge,
        deliveryCharge,
        amount,
      };
    })
    .filter((item) => item.amount > 0);
};

const paymentMethods = new Set([
  "CASH",
  "GPAY",
  "CREDIT",
  "SHOP_CREDIT",
  "CUSTOMER_CREDIT",
  "MIXED",
]);

const updatePaymentTransactionMethod = async (delivery, paymentMethod) => {
  if (!["CASH", "GPAY"].includes(paymentMethod)) {
    return;
  }

  await transactions.updateWhere({ method: paymentMethod }, (query) =>
    query.eq("delivery_id", delivery._id).eq("type", "PAYMENT"),
  );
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

export const createDeliveryService = async (payload) => {
  const phone = payload.phone?.trim();
  const customerName = payload.customerName?.trim();
  const place = payload.place?.trim() || "";
  const normalizedName = normalizeText(customerName);
  const normalizedPlace = normalizeText(place);

  const items = normalizeItems(payload.items);
  const totalAmount =
    items.length > 0
      ? items.reduce((sum, item) => sum + item.amount, 0)
      : toNumber(payload.totalAmount);

  // Validate before reserving an invoice number, so errors don't leave gaps.
  if (totalAmount <= 0) {
    throw new Error("Total amount is required");
  }

  if (!customerName && !phone) {
    throw new Error("Customer name is required");
  }

  // Independent lookups: run together.
  let [customer, invoiceNumber] = await Promise.all([
    findExistingCustomer({ phone, normalizedName, normalizedPlace }),
    generateInvoiceNumber(),
  ]);

  if (!customer) {
    if (!customerName) {
      throw new Error("Customer name is required");
    }

    customer = await customers.create({
      name: customerName,
      phone: phone || null,
      place,
      normalizedName,
      normalizedPlace,
    });
  }

  const paymentMode = ["DIRECT", "CREDIT"].includes(payload.paymentMode)
    ? payload.paymentMode
    : "PENDING";
  const paymentMethod = ["CASH", "GPAY"].includes(payload.paymentMethod)
    ? payload.paymentMethod
    : "CASH";
  const isDirectPayment = paymentMode === "DIRECT";
  const isShopCredit = paymentMode === "CREDIT";

  const delivery = await deliveries.create({
    invoiceNumber,
    customer: customer._id,
    place,
    totalAmount,
    paidAmount: isDirectPayment ? totalAmount : 0,
    creditAmount: isShopCredit ? totalAmount : 0,
    paymentStatus: isDirectPayment ? "PAID" : "PENDING",
    paymentMethod: isDirectPayment
      ? paymentMethod
      : isShopCredit
        ? "SHOP_CREDIT"
        : null,
    items,
  });

  const openingTransaction = isDirectPayment
    ? {
        delivery: delivery._id,
        customer: customer._id,
        amount: totalAmount,
        method: paymentMethod,
        type: "PAYMENT",
        notes: "Payment received while creating delivery",
      }
    : isShopCredit
      ? {
          delivery: delivery._id,
          customer: customer._id,
          amount: totalAmount,
          method: "SHOP_CREDIT",
          type: "CREDIT",
          notes: "Order created as shop credit",
        }
      : null;

  // Balances only read deliveries, so they don't wait for the transaction row.
  const [, updatedCustomer] = await Promise.all([
    openingTransaction ? transactions.create(openingTransaction) : null,
    recalculateCustomerBalances(customer._id),
  ]);

  return {
    ...delivery,
    customer: updatedCustomer || delivery.customer,
  };
};

export const getDeliveriesService = async () => {
  return await deliveries.find({ withCustomer: true });
};

export const getDeliveryByIdService = async (id) => {
  const delivery = await deliveries.findById(id, { withCustomer: true });

  if (!delivery) {
    throw new Error("Delivery not found");
  }

  return delivery;
};

export const updateDeliveryService = async (id, payload) => {
  const delivery = await deliveries.findById(id);

  if (!delivery) {
    return null;
  }

  if (payload.place !== undefined) {
    delivery.place = payload.place;
  }

  if (payload.totalAmount !== undefined) {
    const nextTotal = Number(payload.totalAmount);

    if (!(nextTotal > 0)) {
      throw new Error("Bill amount must be more than 0");
    }

    // Lowering the bill below what was paid would silently create a refund.
    if (nextTotal < Number(delivery.paidAmount || 0)) {
      throw new Error(
        `Bill can't be less than the ${delivery.paidAmount} already paid`,
      );
    }

    delivery.totalAmount = nextTotal;
  }

  if (Array.isArray(payload.items)) {
    delivery.items = payload.items;
  }

  if (payload.paymentMethod !== undefined) {
    delivery.paymentMethod = paymentMethods.has(payload.paymentMethod)
      ? payload.paymentMethod
      : null;
  }

  if (payload.changeGiven !== undefined) {
    delivery.changeGiven = Math.max(0, Number(payload.changeGiven || 0));
  }

  if (payload.customerCredit !== undefined) {
    delivery.customerCredit = Math.max(0, Number(payload.customerCredit || 0));
  }

  syncDeliveryPaymentState(delivery);

  await deliveries.save(delivery);

  const customer = await customers.findById(delivery.customer);

  if (customer) {
    await syncShopCreditTransaction({
      delivery,
      customer,
      amount: delivery.creditAmount,
    });
  }

  await updatePaymentTransactionMethod(delivery, delivery.paymentMethod);
  await recalculateCustomerBalances(delivery.customer);

  return await deliveries.findById(id, { withCustomer: true });
};

export const deleteDeliveryService = async (id) => {
  // Transactions are removed by ON DELETE CASCADE.
  const delivery = await deliveries.remove(id);

  if (delivery) {
    await recalculateCustomerBalances(delivery.customer);
  }

  return delivery;
};

export const searchDeliveriesService = async ({
  search,
  status,
  method,
  place,
}) => {
  return await deliveries.find({
    withCustomer: true,
    filter: (query) => {
      let filtered = query;

      if (status) {
        filtered = filtered.eq("payment_status", status);
      }

      if (method) {
        filtered = filtered.eq("payment_method", method);
      }

      if (place) {
        filtered = filtered.eq("place", place);
      }

      if (search) {
        filtered = filtered.or(ilikeAny(["invoice_number"], search));
      }

      return filtered;
    },
  });
};
