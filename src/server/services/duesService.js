import { deliveries } from "../db";
import { customerDues, totalOwed } from "@/lib/dues";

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
