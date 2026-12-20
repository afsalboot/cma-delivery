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

// Old pending collected for someone else (shop, father, another delivery
// boy), paid along with this order. Only a note on the order: it is not part
// of the bill, the customer's balance or the payment rows.
const OLD_DUE_FOR_MAX = 60;

const applyOldDue = (delivery, oldDueAmount, oldDueFor) => {
  const amount = Math.round(Number(oldDueAmount || 0) * 100) / 100;

  if (!Number.isFinite(amount) || amount <= 0) {
    return;
  }

  delivery.oldDueAmount = Math.round((Number(delivery.oldDueAmount || 0) + amount) * 100) / 100;
  delivery.oldDueFor = String(oldDueFor || "").trim().slice(0, OLD_DUE_FOR_MAX) || delivery.oldDueFor || "";
  delivery.oldDueAt = new Date().toISOString();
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

// Only the customer's id is needed here (balances come from
// recalculateCustomerBalances), and the foreign key guarantees it exists, so
// this skips a second query.
const loadDeliveryAndCustomer = async (deliveryId, customerId = null) => {
  const delivery = await deliveries.findById(deliveryId);

  if (!delivery) {
    throw new Error("This order was deleted. Pull down to refresh.");
  }

  return { delivery, customer: { _id: customerId || delivery.customer } };
};

// Runs fn over items with at most `limit` in flight; returns allSettled results.
const runLimited = async (items, limit, fn) => {
  const results = new Array(items.length);
  let next = 0;

  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;

      try {
        results[index] = { status: "fulfilled", value: await fn(items[index], index) };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
};

export const receivePaymentService = async ({
  deliveryId,
  amount,
  method,
  cashAmount = 0,
  gpayAmount = 0,
  changeGiven = 0,
  roundedTotalAmount = null,
  oldDueAmount = 0,
  oldDueFor = "",
  // Batch callers (pay all / mass pay) recalculate once at the end instead.
  recalc = true,
}) => {
  const { delivery, customer } = await loadDeliveryAndCustomer(deliveryId);

  applyRoundedTotal(delivery, roundedTotalAmount);
  applyOldDue(delivery, oldDueAmount, oldDueFor);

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

  // The payment rows, the credit row and the order are independent writes:
  // run them together instead of one after another.
  const paymentRows = hasSplitPayment
    ? [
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
      ].filter(Boolean)
    : [
        {
          delivery: delivery._id,
          customer: customer._id,
          amount: Number(amount || 0),
          method,
          type: "PAYMENT",
          notes: paymentNotes,
        },
      ];

  const [, , savedDelivery] = await Promise.all([
    transactions.create(paymentRows),
    syncShopCreditTransaction({ delivery, customer, amount: delivery.creditAmount }),
    deliveries.save(delivery),
  ]);

  if (recalc) {
    await recalculateCustomerBalances(customer._id);
  }

  return savedDelivery;
};

// They paid more than was due and not all of it went back now. The rest stays
// on the order as change still to give back (or as their advance), and is
// shown on Home until it is given back or used. `changeGiven` is the part of
// the change returned now (e.g. due 295, got 500, gave back 200: 5 is left).
export const addCustomerCreditService = async ({
  deliveryId,
  paidAmount,
  method,
  cashAmount = 0,
  gpayAmount = 0,
  changeGiven = 0,
  roundedTotalAmount = null,
  oldDueAmount = 0,
  oldDueFor = "",
}) => {
  const { delivery, customer } = await loadDeliveryAndCustomer(deliveryId);

  applyRoundedTotal(delivery, roundedTotalAmount);
  applyOldDue(delivery, oldDueAmount, oldDueFor);

  const received = Number(paidAmount || 0);
  const alreadyPaid = Number(delivery.paidAmount || 0);
  const due = Math.max(0, Number(delivery.totalAmount || 0) - alreadyPaid);
  const extra = Math.round((received - due) * 100) / 100;
  const given = Math.max(0, Math.round(Number(changeGiven || 0) * 100) / 100);

  if (extra <= 0) {
    throw new Error(
      given > 0
        ? "The change you gave is the whole extra. Choose \"Give change\" instead."
        : "Nothing extra was paid, so there is no advance to keep.",
    );
  }

  delivery.paidAmount = alreadyPaid + received;
  delivery.customerCredit = Math.round((Number(delivery.customerCredit || 0) + extra) * 100) / 100;
  delivery.creditAmount = 0;
  delivery.paymentStatus = "PAID";
  delivery.paymentMethod = method;
  delivery.changeGiven = given;

  const notes =
    given > 0
      ? `Got INR ${received + given}, gave back INR ${given}. INR ${extra} change still to give.`
      : `Received INR ${received}. Created INR ${extra} customer credit.`;
  const splitCash = Math.min(Number(cashAmount || 0), received);
  const splitGpay = Math.min(Number(gpayAmount || 0), Math.max(0, received - splitCash));
  // Cash + GPay is saved as two rows, so each counts in the day's cash/GPay.
  const paymentRows =
    method === "MIXED" && splitCash + splitGpay > 0
      ? [
          splitCash > 0 && { amount: splitCash, method: "CASH" },
          splitGpay > 0 && { amount: splitGpay, method: "GPAY" },
        ].filter(Boolean)
      : [{ amount: received, method }];

  const [, , savedDelivery] = await Promise.all([
    transactions.create([
      ...paymentRows.map((row) => ({
        delivery: delivery._id,
        customer: customer._id,
        amount: row.amount,
        method: row.method,
        type: "PAYMENT",
        notes,
      })),
      {
        delivery: delivery._id,
        customer: customer._id,
        amount: extra,
        method: "CREDIT",
        type: "CUSTOMER_CREDIT",
        notes: given > 0 ? "Change still to give back" : "Customer advance balance created",
      },
    ]),
    syncShopCreditTransaction({ delivery, customer, amount: 0 }),
    deliveries.save(delivery),
  ]);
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
    throw new Error("Their advance is less than this amount.");
  }

  applyRoundedTotal(delivery, roundedTotalAmount);

  await consumeCustomerCreditBalance(customer._id, amount, delivery._id);

  delivery.paidAmount = Number(delivery.paidAmount || 0) + Number(amount || 0);
  delivery.paymentMethod = "CUSTOMER_CREDIT";

  syncDeliveryPaymentState(delivery);

  const [, , savedDelivery] = await Promise.all([
    transactions.create({
      delivery: delivery._id,
      customer: customer._id,
      amount: Number(amount || 0),
      method: "CREDIT",
      type: "CUSTOMER_CREDIT",
      notes: "Customer credit used",
    }),
    syncShopCreditTransaction({ delivery, customer, amount: delivery.creditAmount }),
    deliveries.save(delivery),
  ]);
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
    throw new Error("There is no change left to give on this order.");
  }

  if (availableBalance <= 0) {
    throw new Error("This customer has no advance left.");
  }

  if (settleAmount <= 0) {
    throw new Error("Enter an amount above ₹0.");
  }

  if (settleAmount > deliveryCustomerCredit) {
    throw new Error("That is more than the change left on this order.");
  }

  if (settleAmount > availableBalance) {
    throw new Error("That is more than this customer's advance.");
  }

  delivery.customerCredit = Math.max(0, deliveryCustomerCredit - settleAmount);

  const [, savedDelivery] = await Promise.all([
    transactions.create({
      delivery: delivery._id,
      customer: customer._id,
      amount: settleAmount,
      method: "CASH",
      type: "CHANGE_GIVEN",
      notes: "Customer credit settled and closed",
    }),
    deliveries.save(delivery),
  ]);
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

  if (delivery.paymentStatus === "PAID") {
    // Nothing left to owe (e.g. a late offline retry): leave it as it is.
    return delivery;
  }

  // Money already received stays received: only the rest becomes pay later.
  // (Resetting it to 0 here left the old payment row behind, so paying again
  // recorded the same money twice.)
  syncDeliveryPaymentState(delivery);
  delivery.paymentMethod = "SHOP_CREDIT";

  const [, savedDelivery] = await Promise.all([
    syncShopCreditTransaction({ delivery, customer, amount: delivery.creditAmount }),
    deliveries.save(delivery),
  ]);
  await recalculateCustomerBalances(customer._id);

  return savedDelivery;
};

/**
 * "GPay later": the customer will send the money by GPay. The order stays
 * unpaid (like a new "Not paid" order) with a mark, and is NOT shop pay later,
 * so it stays out of what the shop is told. Paying it clears the mark.
 */
export const markGpayLaterService = async (deliveryId, roundedTotalAmount = null, phone = "") => {
  const cleanPhone = String(phone || "").trim();

  if (cleanPhone && cleanPhone.replace(/\D/g, "").length < 10) {
    throw new Error("Enter the full 10-digit phone number.");
  }

  const { delivery, customer } = await loadDeliveryAndCustomer(deliveryId);

  if (delivery.paymentStatus === "PAID") {
    throw new Error("This order is already paid.");
  }

  // Their GPay number becomes the customer's phone number, only when none is
  // saved yet (an existing number is never replaced from here).
  if (cleanPhone) {
    const saved = await customers.findById(customer._id);

    if (saved && !String(saved.phone || "").trim()) {
      await customers.update(customer._id, { phone: cleanPhone });
    }
  }

  applyRoundedTotal(delivery, roundedTotalAmount);
  delivery.payLaterVia = "GPAY";

  if (Number(delivery.paidAmount || 0) <= 0) {
    // Nothing paid yet: same amounts as a fresh unpaid order, no shop credit.
    delivery.paidAmount = 0;
    delivery.creditAmount = 0;
    delivery.paymentStatus = "PENDING";
    delivery.paymentMethod = null;
  } else {
    // Part paid: the rest is what GPay will cover.
    syncDeliveryPaymentState(delivery);
  }

  const [, savedDelivery] = await Promise.all([
    syncShopCreditTransaction({
      delivery,
      customer,
      amount: delivery.paymentStatus === "PARTIAL" ? delivery.creditAmount : 0,
    }),
    deliveries.save(delivery),
  ]);
  await recalculateCustomerBalances(customer._id);

  return savedDelivery;
};

/**
 * Delete one payment entry recorded by mistake (e.g. the same money saved
 * twice). The order's paid amount goes down only by the part of this entry
 * that the order really counts: an entry the order never counted (a duplicate
 * whose money isn't in paidAmount) is just removed.
 */
export const deletePaymentService = async (transactionId) => {
  const [entry] = await transactions.find({
    filter: (query) => query.eq("id", transactionId),
  });

  if (!entry) {
    throw new Error("This payment was already deleted. Pull down to refresh.");
  }

  if (!["PAYMENT", "PAYMENT_RECEIVED"].includes(entry.type)) {
    throw new Error("Only received payments can be deleted here.");
  }

  const deliveryId = entry.delivery;
  const customerId = entry.customer;
  const delivery = deliveryId ? await deliveries.findById(deliveryId) : null;

  if (delivery && Number(delivery.customerCredit || 0) > 0) {
    throw new Error("Part of this money was kept as advance or change. Edit the order instead.");
  }

  let reducedBy = 0;

  if (delivery) {
    const otherPayments = (
      await transactions.find({
        filter: (query) =>
          query.eq("delivery_id", deliveryId).in("type", ["PAYMENT", "PAYMENT_RECEIVED"]).neq("id", transactionId),
      })
    ).reduce((sum, row) => sum + Number(row.amount || 0), 0);
    const amount = Number(entry.amount || 0);
    const paid = Number(delivery.paidAmount || 0);
    // How much the payment rows say more than the order counts.
    const extra = Math.max(0, otherPayments + amount - paid);

    reducedBy = Math.min(paid, Math.max(0, amount - extra));
  }

  await transactions.deleteWhere((query) => query.eq("id", transactionId));

  if (delivery && reducedBy > 0) {
    delivery.paidAmount = Number(delivery.paidAmount || 0) - reducedBy;
    syncDeliveryPaymentState(delivery);

    if (delivery.paidAmount <= 0 && delivery.paymentMethod !== "SHOP_CREDIT") {
      // Back to a plain "Not paid" order, as when it was created.
      delivery.paidAmount = 0;
      delivery.creditAmount = 0;
      delivery.paymentMethod = null;
      delivery.changeGiven = 0;
    }

    const keepsShopCredit = delivery.paymentMethod === "SHOP_CREDIT" || delivery.paymentStatus === "PARTIAL";

    await Promise.all([
      syncShopCreditTransaction({
        delivery,
        customer: { _id: customerId },
        amount: keepsShopCredit ? delivery.creditAmount : 0,
      }),
      deliveries.save(delivery),
    ]);
  }

  if (customerId) {
    await recalculateCustomerBalances(customerId);
  }

  return { deleted: true, orderPaidReducedBy: reducedBy };
};

const orderTime = (delivery) =>
  new Date(delivery.deliveryDate || delivery.createdAt || 0).getTime();

/**
 * One payment covering several open orders of the same customer
 * ("Pay all": today's order + earlier dues). Fills orders oldest first.
 * Cash is used before GPay when the payment is split. Anything left over
 * after every order is paid is recorded as change given on the last order.
 *
 * Not atomic: each order is saved in turn. On failure the error says how
 * many orders were already paid so the user can retry the rest.
 */
export const payAllService = async ({
  customerId,
  deliveryIds = [],
  method,
  amount,
  cashAmount = 0,
  gpayAmount = 0,
}) => {
  if (!customerId || !Array.isArray(deliveryIds) || deliveryIds.length === 0) {
    throw new Error("Choose the orders to pay.");
  }

  if (!["CASH", "GPAY", "MIXED"].includes(method)) {
    throw new Error("Choose Cash, GPay or Cash + GPay.");
  }

  let cashLeft = method === "MIXED" ? Number(cashAmount || 0) : method === "CASH" ? Number(amount || 0) : 0;
  let gpayLeft = method === "MIXED" ? Number(gpayAmount || 0) : method === "GPAY" ? Number(amount || 0) : 0;

  if (cashLeft + gpayLeft <= 0) {
    throw new Error("Enter the amount you received.");
  }

  const orders = [];

  for (const id of deliveryIds) {
    const delivery = await deliveries.findById(id);

    if (!delivery) {
      throw new Error("One of these orders was deleted. Pull down to refresh.");
    }

    if (String(delivery.customer) !== String(customerId)) {
      throw new Error("Choose orders of one customer only.");
    }

    if (delivery.paymentStatus !== "PAID") {
      orders.push(delivery);
    }
  }

  if (orders.length === 0) {
    throw new Error("These orders are already paid.");
  }

  orders.sort((a, b) => orderTime(a) - orderTime(b));

  // Work out each order's share first (pure maths), then save them together.
  const plan = [];

  for (const delivery of orders) {
    const due = Math.max(
      0,
      Number(delivery.totalAmount || 0) - Number(delivery.paidAmount || 0),
    );
    const cashPart = Math.min(cashLeft, due);
    const gpayPart = Math.min(gpayLeft, due - cashPart);
    const portion = cashPart + gpayPart;

    if (portion <= 0) {
      break;
    }

    cashLeft -= cashPart;
    gpayLeft -= gpayPart;

    const partMethod =
      cashPart > 0 && gpayPart > 0 ? "MIXED" : cashPart > 0 ? "CASH" : "GPAY";

    plan.push({
      deliveryId: delivery._id,
      amount: portion,
      method: partMethod,
      cashAmount: partMethod === "MIXED" ? cashPart : 0,
      gpayAmount: partMethod === "MIXED" ? gpayPart : 0,
      changeGiven: 0,
    });
  }

  // Paid more than everything due: the rest went back as change, recorded on
  // the last order paid.
  if (plan.length > 0) {
    plan[plan.length - 1].changeGiven = Math.max(0, cashLeft + gpayLeft);
  }

  const settled = await runLimited(plan, 4, (step) =>
    receivePaymentService({ ...step, recalc: false }),
  );
  await recalculateCustomerBalances(customerId);

  const results = settled.filter((r) => r.status === "fulfilled").map((r) => r.value);
  const failed = settled.find((r) => r.status === "rejected");

  if (failed) {
    throw new Error(
      `Only ${results.length} of ${plan.length} orders got paid. Pull down to refresh, then pay the rest.`,
    );
  }

  return {
    paidOrders: results.length,
    changeGiven: Math.max(0, cashLeft + gpayLeft),
    deliveries: results,
  };
};

/**
 * Mass payment: marks each selected order fully paid by one method
 * (Cash or GPay). Orders may belong to different customers. Already-paid
 * orders are skipped. Not atomic: on failure the error says how many were
 * already paid.
 */
export const massPayService = async ({ deliveryIds = [], method }) => {
  if (!Array.isArray(deliveryIds) || deliveryIds.length === 0) {
    throw new Error("Choose at least one order.");
  }

  if (!["CASH", "GPAY"].includes(method)) {
    throw new Error("Choose Cash or GPay.");
  }

  // One query for every selected order instead of one per order.
  const selected = await deliveries.find({
    columns: "id, customer_id, total_amount, paid_amount, payment_status",
    filter: (query) => query.in("id", deliveryIds.map(String)),
  });
  const plan = selected
    .filter((delivery) => delivery.paymentStatus !== "PAID")
    .map((delivery) => ({
      deliveryId: delivery._id,
      customerId: delivery.customer,
      due: Math.max(0, Number(delivery.totalAmount || 0) - Number(delivery.paidAmount || 0)),
    }))
    .filter((step) => step.due > 0);

  const settled = await runLimited(plan, 4, (step) =>
    receivePaymentService({ deliveryId: step.deliveryId, amount: step.due, method, recalc: false }),
  );

  // Each touched customer's totals are recalculated once.
  await Promise.all(
    [...new Set(plan.map((step) => String(step.customerId)))].map((id) =>
      recalculateCustomerBalances(id),
    ),
  );

  const paid = plan.filter((_, index) => settled[index].status === "fulfilled");
  const failed = settled.find((r) => r.status === "rejected");
  const paidOrders = paid.length;
  const paidAmount = paid.reduce((sum, step) => sum + step.due, 0);

  if (failed) {
    throw new Error(
      `Only ${paidOrders} of ${plan.length} orders got paid. Pull down to refresh, then pay the rest.`,
    );
  }

  return { paidOrders, paidAmount };
};
