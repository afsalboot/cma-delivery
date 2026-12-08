// The one definition of "money customers still owe", used by the server
// (dashboard, customers, dues, summary APIs) and the browser alike.
//
//   owed = sum of open order balances (unpaid + part-paid)
//          - money we hold for that customer (customer credit balance)
//
// An order's balance is its recorded credit amount, or total - paid when no
// credit amount is stored. Paid orders owe nothing.

const num = (value) => Number(value || 0);
const round2 = (value) => Math.round(value * 100) / 100;

export const isOrderOpen = (order) => order?.paymentStatus !== "PAID";

/** Balance still due on one order (0 when paid). */
export const orderDue = (order) =>
  isOrderOpen(order)
    ? Math.max(0, num(order?.creditAmount) || num(order?.totalAmount) - num(order?.paidAmount))
    : 0;

const customerOf = (order) => (order?.customer && typeof order.customer === "object" ? order.customer : null);
const customerIdOf = (order) => String(customerOf(order)?._id || order?.customer || order?._id || "");

/**
 * One row per customer who owes money, biggest first.
 * `orders` must include every open order and every order holding customer
 * credit for the customers concerned (other orders are ignored).
 * since: orders on/after it set `newSince`.
 * @returns {{ id, name, phone, place, due, orders, oldest, newSince }[]}
 */
export const customerDues = (orders = [], since = null) => {
  const sinceTime = since ? new Date(since).getTime() : null;
  const map = new Map();

  for (const order of orders) {
    const due = orderDue(order);
    const credit = Math.max(0, num(order?.customerCredit));

    if (due <= 0 && credit <= 0) {
      continue;
    }

    const id = customerIdOf(order);
    const customer = customerOf(order);

    if (!map.has(id)) {
      map.set(id, {
        id,
        name: customer?.name || "Unknown customer",
        phone: customer?.phone || "",
        place: String(order.place || customer?.place || "").trim(),
        due: 0,
        credit: 0,
        orders: 0,
        oldest: null,
        newSince: false,
      });
    }

    const row = map.get(id);
    row.credit += credit;

    if (due > 0) {
      const when = order.deliveryDate || order.createdAt;
      row.due += due;
      row.orders += 1;
      row.oldest = !row.oldest || new Date(when) < new Date(row.oldest) ? when : row.oldest;
      row.newSince ||= sinceTime !== null && new Date(when).getTime() >= sinceTime;
    }
  }

  return [...map.values()]
    .map(({ credit, ...row }) => ({ ...row, due: round2(Math.max(0, row.due - credit)) }))
    .filter((row) => row.due > 0)
    .sort((a, b) => b.due - a.due);
};

/** Total owed across customers. */
export const totalOwed = (rows) => round2(rows.reduce((sum, row) => sum + row.due, 0));

/** Owed by one customer, from all of that customer's orders. */
export const customerOwed = (orders = []) => {
  let due = 0;
  let credit = 0;

  for (const order of orders) {
    due += orderDue(order);
    credit += Math.max(0, num(order?.customerCredit));
  }

  return round2(Math.max(0, due - credit));
};
