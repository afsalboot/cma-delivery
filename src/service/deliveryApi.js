import api from "@/utils/api";

// params (all optional): page, limit, from, to, status, customerId
export const getDeliveries = async (params = {}) => {
  const res = await api.get("/deliveries", { params });

  return res.data;
};

export const getDelivery =
  async (id) => {
    const res =
      await api.get(
        `/deliveries/${id}`
      );

    return res.data;
  };

export const createDelivery =
  async (payload) => {
    const res =
      await api.post(
        "/deliveries",
        payload,
        // No reply in 15 s (weak signal): saved on the phone instead.
        { timeout: 15000 }
      );

    return res.data;
  };

export const updateDelivery =
  async (
    id,
    payload
  ) => {
    const res =
      await api.put(
        `/deliveries/${id}`,
        payload
      );

    return res.data;
  };

export const deleteDelivery =
  async (id) => {
    const res =
      await api.delete(
        `/deliveries/${id}`
      );

    return res.data;
  };