import { transactions } from "../db";

export const syncShopCreditTransaction = async ({
  delivery,
  customer,
  amount,
}) => {
  const creditAmount = Math.max(0, Number(amount || 0));
  const filter = (query) =>
    query
      .eq("delivery_id", delivery._id)
      .eq("customer_id", customer._id)
      .eq("type", "CREDIT");

  if (creditAmount <= 0) {
    await transactions.deleteWhere(filter);
    return;
  }

  const existingTransactions = await transactions.find({
    filter,
    ascending: true,
  });

  if (existingTransactions.length === 0) {
    await transactions.create({
      delivery: delivery._id,
      customer: customer._id,
      amount: creditAmount,
      method: "SHOP_CREDIT",
      type: "CREDIT",
      notes: "Remaining amount due",
    });
    return;
  }

  const [primaryTransaction, ...duplicates] = existingTransactions;

  await transactions.update(primaryTransaction._id, {
    amount: creditAmount,
    method: "SHOP_CREDIT",
    notes: "Remaining amount due",
  });

  if (duplicates.length > 0) {
    await transactions.deleteWhere((query) =>
      query.in(
        "id",
        duplicates.map((transaction) => transaction._id),
      ),
    );
  }
};
