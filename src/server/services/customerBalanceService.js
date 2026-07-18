import Customer from "../models/Customer";
import Delivery from "../models/Delivery";

const getBalancesForCustomer = async (customerId) => {
  const deliveries = await Delivery.find({
    customer: customerId,
  }).select("totalAmount creditAmount customerCredit");

  return deliveries.reduce(
    (totals, delivery) => {
      totals.totalOrders += 1;
      totals.totalSpent += Number(delivery.totalAmount || 0);
      totals.totalCredit += Math.max(0, Number(delivery.creditAmount || 0));
      totals.customerCreditBalance += Math.max(
        0,
        Number(delivery.customerCredit || 0),
      );

      return totals;
    },
    {
      totalOrders: 0,
      totalSpent: 0,
      totalCredit: 0,
      customerCreditBalance: 0,
    },
  );
};

export const recalculateCustomerBalances = async (customerId) => {
  if (!customerId) {
    return null;
  }

  const balances = await getBalancesForCustomer(customerId);

  return await Customer.findByIdAndUpdate(
    customerId,
    {
      $set: balances,
    },
    {
      new: true,
      runValidators: true,
    },
  );
};

export const recalculateAllCustomerBalances = async () => {
  const customers = await Customer.find().select("_id");

  await Promise.all(
    customers.map((customer) => recalculateCustomerBalances(customer._id)),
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

  const creditDeliveries = await Delivery.find({
    customer: customerId,
    customerCredit: {
      $gt: 0,
    },
    ...(excludeDeliveryId
      ? {
          _id: {
            $ne: excludeDeliveryId,
          },
        }
      : {}),
  }).sort({
    createdAt: 1,
  });

  for (const creditDelivery of creditDeliveries) {
    if (remainingAmount <= 0) {
      break;
    }

    const currentCredit = Number(creditDelivery.customerCredit || 0);
    const appliedCredit = Math.min(currentCredit, remainingAmount);

    creditDelivery.customerCredit = Math.max(0, currentCredit - appliedCredit);
    remainingAmount -= appliedCredit;

    await creditDelivery.save();
  }
};
