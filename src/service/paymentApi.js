import api from "@/utils/api";

export const receivePayment = async (
  payload
) => {
  const { data } = await api.post(
    "/payments",
    payload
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
    }
  );

  return data;
};

export const createCustomerCredit =
  async (payload) => {
    const { data } = await api.post(
      "/payments/customer-credit",
      payload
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
