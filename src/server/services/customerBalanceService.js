import { customers, deliveries } from "../db";
import { orderDue } from "@/lib/dues";

const emptyBalances = () => ({
  totalOrders: 0,
  totalSpent: 0,
  totalCredit: 0,
  customerCreditBalance: 0,
});

const addDelivery = (totals, delivery) => {
  totals.totalOrders += 1;
  totals.totalSpent += Number(delivery.totalAmount || 0);
  // Open balance on unpaid + part-paid orders (same rule as /dues).
  totals.totalCredit += orderDue(delivery);
  totals.customerCreditBalance += Math.max(
    0,
    Number(delivery.customerCredit || 0),
  );

  return totals;
};

const BALANCE_COLUMNS =
  "id, customer_id, total_amount, paid_amount, credit_amount, customer_credit, payment_status";

const round2 = (value) => Math.round(Number(value || 0) * 100) / 100;

// What the customer owes after money we hold for them is taken off. Not
// stored; added to every customer the API returns.
export const withTotalDue = (customer) =>
  customer && {
    ...customer,
    totalDue: round2(Math.max(0, Number(customer.totalCredit || 0) - Number(customer.customerCreditBalance || 0))),
  };

const roundBalances = (balances) => ({
  ...balances,
  totalSpent: round2(balances.totalSpent),
  totalCredit: round2(balances.totalCredit),
  customerCreditBalance: round2(balances.customerCreditBalance),
});

const balancesDiffer = (customer, balances) =>
  Object.keys(balances).some(
    (key) => Number(customer[key] || 0) !== Number(balances[key] || 0),
  );

export const recalculateCustomerBalances = async (customerId) => {
  if (!customerId) {
    return null;
  }

  const customerDeliveries = await deliveries.find({
    columns: BALANCE_COLUMNS,
    filter: (query) => query.eq("customer_id", customerId),
  });
  const balances = roundBalances(customerDeliveries.reduce(addDelivery, emptyBalances()));

  return withTotalDue(await customers.update(customerId, balances));
};

// Two queries total, and only writes customers whose stored totals drifted.
// Returns the customer list with corrected totals (saves a second read).
export const recalculateAllCustomerBalances = async () => {
  const [allCustomers, allDeliveries] = await Promise.all([
    customers.list(),
    deliveries.find({ columns: BALANCE_COLUMNS }),
  ]);
  const balancesByCustomer = new Map();

  for (const delivery of allDeliveries) {
    const key = String(delivery.customer);

    if (!balancesByCustomer.has(key)) {
      balancesByCustomer.set(key, emptyBalances());
    }

    addDelivery(balancesByCustomer.get(key), delivery);
  }

  await Promise.all(
    allCustomers.map((customer) => {
      const balances = roundBalances(
        balancesByCustomer.get(String(customer._id)) || emptyBalances(),
      );

      return balancesDiffer(customer, balances)
        ? customers.update(customer._id, balances)
        : null;
    }),
  );

  return allCustomers.map((customer) =>
    withTotalDue({
      ...customer,
      ...roundBalances(balancesByCustomer.get(String(customer._id)) || emptyBalances()),
    }),
  );
};

export const consumeCustomerCreditBalance = async (
  customerId,
  amount,
  excludeDeliveryId = null,
) => {
  let remainingAmount = Math.max(0, Number(amount || 0));

  if (!customerId || remainingAmount <= 0) {
    return;
  }

  const creditDeliveries = await deliveries.find({
    ascending: true,
    filter: (query) => {
      const filtered = query
        .eq("customer_id", customerId)
        .gt("customer_credit", 0);

      return excludeDeliveryId
        ? filtered.neq("id", excludeDeliveryId)
        : filtered;
    },
  });

  for (const creditDelivery of creditDeliveries) {
    if (remainingAmount <= 0) {
      break;
    }

    const currentCredit = Number(creditDelivery.customerCredit || 0);
    const appliedCredit = Math.min(currentCredit, remainingAmount);

    remainingAmount -= appliedCredit;

    await deliveries.update(creditDelivery._id, {
      customerCredit: Math.max(0, currentCredit - appliedCredit),
    });
  }
};
