import api from "@/utils/api";

/** Bill number rules: { order, hotel }, each { prefix, date, padding, reset, next }. */
export const getNumbering = async () => (await api.get("/settings/numbering")).data.data;

/** Saves one kind's rules; returns them as saved. */
export const saveNumbering = async (payload) => (await api.put("/settings/numbering", payload)).data.data;

/** Shop details + pay per order: { name, address, phone, gpay, upiIds, defaultUpi, payPerOrder }. */
export const getShop = async () => (await api.get("/settings/shop")).data.data;

export const saveShop = async (payload) => (await api.put("/settings/shop", payload)).data.data;
