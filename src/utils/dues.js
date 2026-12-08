import { getDueAmount, isOrderOpen } from "./orderStatus";

// Who still owes money, from the loaded orders.

const customerOf = (order) => (order.customer && typeof order.customer === "object" ? order.customer : null);

/**
 * One row per customer with money due, biggest first.
 * @returns {{ id, name, phone, place, due, orders, oldest, newSince }[]}
 *   newSince: true when one of the owing orders is on/after `since`.
 */
export const getCustomerDues = (deliveries = [], since = null) => {
  const map = new Map();
  const sinceTime = since ? new Date(since).getTime() : null;

  deliveries.forEach((order) => {
    const due = isOrderOpen(order) ? getDueAmount(order) : 0;

    if (due <= 0) {
      return;
    }

    const customer = customerOf(order);
    const id = customer?._id || order.customer || order._id;

    if (!map.has(id)) {
      map.set(id, {
        id,
        name: customer?.name || "Unknown customer",
        phone: customer?.phone || "",
        place: (order.place || customer?.place || "").trim(),
        due: 0,
        orders: 0,
        oldest: null,
        newSince: false,
      });
    }

    const row = map.get(id);
    const when = order.deliveryDate || order.createdAt;
    row.due += due;
    row.orders += 1;
    row.oldest = !row.oldest || new Date(when) < new Date(row.oldest) ? when : row.oldest;
    row.newSince ||= sinceTime !== null && new Date(when).getTime() >= sinceTime;
  });

  return [...map.values()].sort((a, b) => b.due - a.due);
};

const areaKey = (place) => place.toLowerCase().replace(/\s+/g, " ").trim();

/** Dues grouped by place (case/space-insensitive), biggest area first. */
export const groupDuesByArea = (dues) => {
  const areas = new Map();

  dues.forEach((row) => {
    const key = areaKey(row.place) || "";

    if (!areas.has(key)) {
      areas.set(key, { key, name: row.place || "No place saved", total: 0, people: [] });
    }

    const area = areas.get(key);
    area.total += row.due;
    area.people.push(row);
  });

  return [...areas.values()].sort((a, b) => {
    // "No place saved" always last.
    if (!a.key !== !b.key) {
      return a.key ? -1 : 1;
    }
    return b.total - a.total;
  });
};
