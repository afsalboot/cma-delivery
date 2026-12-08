import api from "@/utils/api";

/** Money for one local day (Date objects) + cash in hand. */
export const getCashSummary = async (from, to) => {
  const res = await api.get("/cash", {
    params: { from: from.toISOString(), to: to.toISOString(), tz: new Date().getTimezoneOffset() },
  });

  return res.data.data;
};

export const addHandover = async ({ amount, notes }) => (await api.post("/cash/handovers", { amount, notes })).data.data;

export const removeHandover = async (id) => (await api.delete(`/cash/handovers/${id}`)).data.data;
