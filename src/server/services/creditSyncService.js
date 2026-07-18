import Transaction from "../models/Transaction";

export const syncShopCreditTransaction = async ({
  delivery,
  customer,
  amount,
}) => {
  const creditAmount = Math.max(0, Number(amount || 0));
  const query = {
    delivery: delivery._id,
    customer: customer._id,
    type: "CREDIT",
  };

  if (creditAmount <= 0) {
    await Transaction.deleteMany(query);
    return;
  }

  const existingTransactions = await Transaction.find(query).sort({
    createdAt: 1,
  });

  if (existingTransactions.length === 0) {
    await Transaction.create({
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

  primaryTransaction.amount = creditAmount;
  primaryTransaction.method = "SHOP_CREDIT";
  primaryTransaction.notes = "Remaining amount due";

  await primaryTransaction.save();

  if (duplicates.length > 0) {
    await Transaction.deleteMany({
      _id: {
        $in: duplicates.map((transaction) => transaction._id),
      },
    });
  }
};
