import { deliveries, transactions as transactionsRepo } from "../db";

const normalizeText = (value) => String(value || "").trim().toLowerCase();

const getDateRange = ({ fromDate, toDate }) => {
  const range = {};

  if (fromDate) {
    range.gte = new Date(`${fromDate}T00:00:00`).toISOString();
  }

  if (toDate) {
    range.lte = new Date(`${toDate}T23:59:59`).toISOString();
  }

  return Object.keys(range).length > 0 ? range : null;
};

const applyDateRange = (query, column, range) => {
  let filtered = query;

  if (range?.gte) {
    filtered = filtered.gte(column, range.gte);
  }

  if (range?.lte) {
    filtered = filtered.lte(column, range.lte);
  }

  return filtered;
};

const getDeliveryKey = (transaction) =>
  String(transaction.delivery?._id || transaction.delivery || "");

const serializeTransaction = (transaction) => transaction;

const mergeCustomerCreditTransactions = (transactions) => {
  const paymentDeliveryKeys = new Set(
    transactions
      .filter((transaction) => transaction.type === "PAYMENT")
      .map(getDeliveryKey)
      .filter(Boolean),
  );
  const creditByDelivery = transactions.reduce((acc, transaction) => {
    if (transaction.type !== "CUSTOMER_CREDIT") {
      return acc;
    }

    const deliveryKey = getDeliveryKey(transaction);

    if (deliveryKey) {
      acc.set(deliveryKey, transaction);
    }

    return acc;
  }, new Map());

  return transactions.reduce((items, transaction) => {
    const deliveryKey = getDeliveryKey(transaction);
    const pairedCredit =
      transaction.type === "PAYMENT" && deliveryKey
        ? creditByDelivery.get(deliveryKey)
        : null;

    if (pairedCredit) {
      items.push({
        ...serializeTransaction(transaction),
        customerCreditCreated: Number(pairedCredit.amount || 0),
        customerCreditTransactionId: pairedCredit._id,
        notes: [transaction.notes, pairedCredit.notes]
          .filter(Boolean)
          .join(" · "),
      });
      return items;
    }

    if (
      transaction.type === "CUSTOMER_CREDIT" &&
      deliveryKey &&
      paymentDeliveryKeys.has(deliveryKey)
    ) {
      return items;
    }

    items.push(transaction);
    return items;
  }, []);
};

export const getAccountsService = async ({
  search = "",
  type = "",
  method = "",
  customerId = "",
  fromDate = "",
  toDate = "",
  page = 1,
  limit = 0,
} = {}) => {
  const dateRange = getDateRange({
    fromDate,
    toDate,
  });

  let transactions = await transactionsRepo.find({
    withRefs: true,
    filter: (query) => {
      let filtered = query;

      if (type) {
        filtered = filtered.eq("type", type);
      }

      if (method) {
        filtered = filtered.eq("method", method);
      }

      if (customerId) {
        filtered = filtered.eq("customer_id", customerId);
      }

      return applyDateRange(filtered, "created_at", dateRange);
    },
  });

  transactions = transactions.filter((transaction) => {
    if (transaction.type !== "CREDIT") {
      return true;
    }

    return Number(transaction.delivery?.creditAmount || 0) > 0;
  });

  const shouldIncludeOpenCredits =
    (!type || type === "CREDIT") &&
    (!method || method === "SHOP_CREDIT" || method === "CREDIT");

  if (shouldIncludeOpenCredits) {
    const creditTransactionDeliveryIds = new Set(
      transactions
        .filter((transaction) => transaction.type === "CREDIT")
        .map(getDeliveryKey)
        .filter(Boolean),
    );

    const openCreditDeliveries = (
      await deliveries.find({
        withCustomer: true,
        orderBy: "updated_at",
        filter: (query) => {
          let filtered = query.gt("credit_amount", 0);

          if (customerId) {
            filtered = filtered.eq("customer_id", customerId);
          }

          return applyDateRange(filtered, "updated_at", dateRange);
        },
      })
    ).filter(
      (delivery) => !creditTransactionDeliveryIds.has(String(delivery._id)),
    );

    transactions = [
      ...transactions,
      ...openCreditDeliveries.map((delivery) => ({
        _id: `due-${delivery._id}`,
        delivery,
        customer: delivery.customer,
        amount: delivery.creditAmount,
        method: "SHOP_CREDIT",
        type: "CREDIT",
        notes: "Current amount due",
        createdAt: delivery.updatedAt || delivery.createdAt,
        updatedAt: delivery.updatedAt || delivery.createdAt,
      })),
    ].sort((first, second) => {
      return new Date(second.createdAt) - new Date(first.createdAt);
    });
  }

  const normalizedSearch = normalizeText(search);

  if (normalizedSearch) {
    transactions = transactions.filter((transaction) => {
      const searchableText = [
        transaction.customer?.name,
        transaction.customer?.phone,
        transaction.customer?.place,
        ...(transaction.customer?.gpayNames || []),
        transaction.delivery?.invoiceNumber,
        transaction.delivery?.place,
        transaction.type,
        transaction.method,
        transaction.notes,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchableText.includes(normalizedSearch);
    });
  }

  const typeSummary = transactions.reduce((acc, transaction) => {
    const key = transaction.type || "UNKNOWN";
    acc[key] = (acc[key] || 0) + Number(transaction.amount || 0);
    return acc;
  }, {});

  transactions = mergeCustomerCreditTransactions(transactions);

  const totalAmount = transactions.reduce(
    (sum, transaction) => sum + Number(transaction.amount || 0),
    0,
  );

  const parsedPage = Math.max(1, Number(page || 1));
  const parsedLimit = Math.max(0, Number(limit || 0));
  const totalCount = transactions.length;
  const totalPages =
    parsedLimit > 0 ? Math.max(1, Math.ceil(totalCount / parsedLimit)) : 1;
  const activePage = Math.min(parsedPage, totalPages);
  const pageStart = parsedLimit > 0 ? (activePage - 1) * parsedLimit : 0;

  return {
    transactions:
      parsedLimit > 0
        ? transactions.slice(pageStart, pageStart + parsedLimit)
        : transactions,
    totalCount,
    totalAmount,
    typeSummary,
    page: activePage,
    limit: parsedLimit,
    totalPages,
  };
};
