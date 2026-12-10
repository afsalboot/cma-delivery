import api from "@/utils/api";

const data = (res) => res.data.data;

export const getHotels = async () => data(await api.get("/hotels"));
export const getHotelsReport = async ({ from, to } = {}) => data(await api.get("/hotels/report", { params: { from, to } }));
export const getHotel = async (id, { from, to } = {}) => data(await api.get(`/hotels/${id}`, { params: { from, to } }));
export const createHotel = async (payload) => data(await api.post("/hotels", payload));
export const updateHotel = async (id, payload) => data(await api.put(`/hotels/${id}`, payload));
export const deleteHotel = async (id) => data(await api.delete(`/hotels/${id}`));

export const getHotelBill = async (id) => data(await api.get(`/hotel-bills/${id}`));
export const saveHotelBill = async (payload) => data(await api.post("/hotel-bills", payload));
export const deleteHotelBill = async (id) => data(await api.delete(`/hotel-bills/${id}`));

export const addHotelEntry = async (payload) => data(await api.post("/hotel-ledger", payload));
export const updateHotelEntry = async (id, payload) => data(await api.put(`/hotel-ledger/${id}`, payload));
export const deleteHotelEntry = async (id) => data(await api.delete(`/hotel-ledger/${id}`));
