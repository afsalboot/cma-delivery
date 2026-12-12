import { deliveries } from "../db";
import { customerDues, orderDue, totalOwed } from "@/lib/dues";

// Only the rows that can affect what customers owe: open orders and orders
// holding customer credit. The database does the filtering, so this stays
// small however many paid orders there are.
const DUES_COLUMNS =
  "id, customer_id, place, delivery_date, created_at, total_amount, paid_amount, credit_amount, customer_credit, payment_status, customer:customers(id, name, phone, place)";

export const loadDueOrders = () =>
  deliveries.find({
    columns: DUES_COLUMNS,
    ascending: true,
    filter: (query) => query.or("payment_status.neq.PAID,customer_credit.gt.0"),
  });

/** { rows, total, count } — rows as in customerDues(). */
export const getDuesService = async ({ since = null, orders = null } = {}) => {
  const rows = customerDues(orders || (await loadDueOrders()), since);

  return { rows, total: totalOwed(rows), count: rows.length };
};

// Open orders grouped by customer, with the details needed to tell who sent a
// GPay payment: GPay names, each order's balance and its "GPay later" mark.
const PAYERS_COLUMNS =
  "id, invoice_number, customer_id, delivery_date, created_at, total_amount, paid_amount, credit_amount, customer_credit, payment_status, pay_later_via, customer:customers(*)";

/** @returns {{ id, name, place, phone, gpayNames, due, orders: { id, invoiceNumber, due, gpayLater, date }[] }[]} */
export const getOpenPayersService = async () => {
  const rows = await deliveries.find({
    columns: PAYERS_COLUMNS,
    ascending: true,
    filter: (query) => query.neq("payment_status", "PAID"),
  });
  const map = new Map();

  for (const order of rows) {
    const due = orderDue(order);
    const customer = order.customer && typeof order.customer === "object" ? order.customer : null;

    if (due <= 0 || !customer) {
      continue;
    }

    if (!map.has(customer._id)) {
      map.set(customer._id, {
        id: customer._id,
        name: customer.name || "Unknown customer",
        place: customer.place || "",
        phone: customer.phone || "",
        gpayNames: customer.gpayNames || [],
        // Advance they paid is taken off what they owe, as everywhere else.
        credit: Number(customer.customerCreditBalance || 0),
        due: 0,
        orders: [],
      });
    }

    const payer = map.get(customer._id);
    payer.due += due;
    payer.orders.push({
      id: order._id,
      invoiceNumber: order.invoiceNumber,
      due: Math.round(due * 100) / 100,
      gpayLater: order.payLaterVia === "GPAY",
      date: order.deliveryDate || order.createdAt,
    });
  }

  return [...map.values()]
    .map(({ credit, ...payer }) => ({ ...payer, due: Math.round(Math.max(0, payer.due - credit) * 100) / 100 }))
    .filter((payer) => payer.due > 0);
};
