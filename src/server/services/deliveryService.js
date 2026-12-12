import { customers, deliveries, ilikeAny, transactions } from "../db";
import generateInvoiceNumber from "../utils/generateInvoice";
import { orderDue } from "@/lib/dues";
import { runAfterResponse } from "../lib/after";
import { recalculateCustomerBalances, withTotalDue } from "./customerBalanceService";
import { syncShopCreditTransaction } from "./creditSyncService";
import { findExistingCustomer } from "./customerService";
import { getPayPerOrder } from "./shopService";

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

const VALID_CLIENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    throw new Error("Enter the order amount.");
  }

  if (!customerName && !phone) {
    throw new Error("Enter the customer's name.");
  }

  // Orders saved offline carry an id made on the phone. Uploading the same
  // order twice (lost reply, retry) must not create it twice.
  const clientId = VALID_CLIENT_ID.test(String(payload.clientId || "")) ? String(payload.clientId) : null;

  if (clientId) {
    const existing = await deliveries.findById(clientId, { withCustomer: true });

    if (existing) {
      return existing;
    }
  }

  // A customer picked from the list is used as is (their place may have been
  // changed on the form: save it). Otherwise look them up by phone or name+place.
  const chosen = payload.customerId ? await customers.findById(String(payload.customerId)) : null;

  // Independent lookups: run together.
  let [customer, invoiceNumber] = await Promise.all([
    chosen || findExistingCustomer({ phone, normalizedName, normalizedPlace }),
    generateInvoiceNumber(),
  ]);

  if (chosen) {
    const patch = {};

    if (place && place !== chosen.place) {
      patch.place = place;
      patch.normalizedPlace = normalizedPlace;
    }

    if (phone && !chosen.phone) {
      patch.phone = phone;
    }

    if (Object.keys(patch).length > 0) {
      customer = (await customers.update(chosen._id, patch)) || chosen;
    }
  }

  if (!customer) {
    if (!customerName) {
      throw new Error("Enter the customer's name.");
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

  // Saved offline: keep the time it was saved on the phone (within the last
  // 3 days, never in the future), not the upload time.
  const savedAt = clientId && payload.savedAt ? new Date(payload.savedAt) : null;
  const offlineTime =
    savedAt && !Number.isNaN(savedAt.getTime()) && savedAt <= new Date() && Date.now() - savedAt.getTime() < 3 * 86400000
      ? savedAt.toISOString()
      : null;

  // The delivery boy's pay for this order: the rate in Settings now. Later
  // changes to the rate don't touch orders already made.
  const payPerOrder = await getPayPerOrder().catch(() => null);

  const delivery = await deliveries.create({
    ...(clientId ? { _id: clientId } : {}),
    ...(payPerOrder !== null ? { deliveryBoyPayoutAmount: payPerOrder } : {}),
    ...(offlineTime ? { deliveryDate: offlineTime, createdAt: offlineTime } : {}),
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

  if (openingTransaction) {
    await transactions.create(openingTransaction);
  }

  // The full balance recount (read every order of the customer, then write)
  // runs after the response is sent; the reply carries the totals with this
  // order added, so the screen is right straight away.
  runAfterResponse(() => recalculateCustomerBalances(customer._id));

  const joined = delivery.customer && typeof delivery.customer === "object" ? delivery.customer : customer;

  return {
    ...delivery,
    customer: withTotalDue({
      ...joined,
      totalOrders: Number(joined.totalOrders || 0) + 1,
      totalSpent: Number(joined.totalSpent || 0) + totalAmount,
      totalCredit: Number(joined.totalCredit || 0) + orderDue(delivery),
      lastOrderDate: delivery.createdAt,
    }),
  };
};

/**
 * Orders, newest first. Every filter is optional; with no `limit` the whole
 * (filtered) list comes back, as before.
 *   page, limit        server-side paging (limit max 200)
 *   from, to           ISO times on created_at (to is exclusive)
 *   status             open | paid | PENDING | PARTIAL | PAID
 *   customerId         one customer's orders
 */
export const getDeliveriesService = async ({ page = 1, limit = 0, from, to, status, customerId } = {}) => {
  const filter = (query) => {
    let filtered = query;

    if (from) filtered = filtered.gte("created_at", from);
    if (to) filtered = filtered.lt("created_at", to);
    if (customerId) filtered = filtered.eq("customer_id", customerId);
    if (status === "open") filtered = filtered.neq("payment_status", "PAID");
    else if (status === "paid") filtered = filtered.eq("payment_status", "PAID");
    else if (["PENDING", "PARTIAL", "PAID"].includes(status)) filtered = filtered.eq("payment_status", status);

    return filtered;
  };

  const size = Math.min(200, Math.max(0, Number(limit) || 0));

  if (!size) {
    return { data: await deliveries.find({ withCustomer: true, filter }) };
  }

  const current = Math.max(1, Number(page) || 1);
  const { rows, total } = await deliveries.findPage({ withCustomer: true, filter, offset: (current - 1) * size, limit: size });

  return { data: rows, page: current, limit: size, total, totalPages: Math.max(1, Math.ceil(total / size)) };
};

export const getDeliveryByIdService = async (id) => {
  const delivery = await deliveries.findById(id, { withCustomer: true });

  if (!delivery) {
    throw new Error("This order was deleted. Pull down to refresh.");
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
      throw new Error("Enter a bill amount above ₹0.");
    }

    // Lowering the bill below what was paid would silently create a refund.
    if (nextTotal < Number(delivery.paidAmount || 0)) {
      throw new Error(
        `The bill can't be less than ₹${delivery.paidAmount}, because that much is already paid.`,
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
