import api from "@/utils/api";

export const getPlaces = async () => (await api.get("/places")).data;

export const createPlace = async (payload) => (await api.post("/places", payload)).data;

export const updatePlace = async (id, payload) => (await api.put(`/places/${id}`, payload)).data;

export const deletePlace = async (id, moveTo) =>
  (await api.delete(`/places/${id}`, { params: moveTo ? { moveTo } : {} })).data;

export const assignPlaceText = async (text, to) => (await api.post("/places/assign", { text, to })).data;
