import api from "@/utils/api";

export const receivePayment = async (
  payload
) => {
  // No reply in 15 s (weak signal): saved on the phone instead.
  const { data } = await api.post(
    "/payments",
    payload,
    { timeout: 15000 }
  );

  return data;
};

export const markCredit = async (
  deliveryId,
  payload = {},
) => {
  const { data } = await api.post(
    "/payments/credit",
    {
      deliveryId,
      ...payload,
    },
    { timeout: 15000 }
  );

  return data;
};

// "GPay later": unpaid, the customer will send it by GPay.
export const markGpayLater = async (deliveryId, payload = {}) => {
  const { data } = await api.post("/payments/gpay-later", { deliveryId, ...payload }, { timeout: 15000 });

  return data;
};

export const createCustomerCredit =
  async (payload) => {
    const { data } = await api.post(
      "/payments/customer-credit",
      payload,
      { timeout: 15000 }
    );

    return data;
  };

export const applyCustomerCredit =
  async (payload) => {
    const { data } = await api.post(
      "/payments/use-customer-credit",
      payload
    );

    return data;
  };

export const settleCustomerCredit =
  async (payload) => {
    const { data } = await api.post(
      "/payments/settle-customer-credit",
      payload
    );

    return data;
  };

// One payment across several open orders of one customer (oldest first).
export const payAll = async (payload) => {
  const { data } = await api.post("/payments/pay-all", payload);

  return data;
};

// Marks many selected orders (any customers) fully paid by Cash or GPay.
export const massPay = async (payload) => {
  const { data } = await api.post("/payments/mass-pay", payload);

  return data;
};

// Customers who owe, with GPay names and open orders (to tell who sent a payment).
export const getOpenPayers = async () => (await api.get("/payments/open-payers")).data.data;

// Remove one payment entry saved by mistake.
export const deletePayment = async (transactionId) => (await api.delete(`/payments/${transactionId}`)).data.data;
