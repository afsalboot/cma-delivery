import api from "@/utils/api";

/** Bill number rules: { order, hotel }, each { prefix, date, padding, reset, next }. */
export const getNumbering = async () => (await api.get("/settings/numbering")).data.data;

/** Saves one kind's rules; returns them as saved. */
export const saveNumbering = async (payload) => (await api.put("/settings/numbering", payload)).data.data;
