import api from "@/utils/api";

import { useQuery } from "@/utils/queryCache";

export const PROFILE_KEY = "profile";

export const getProfile = async () => (await api.get("/profile")).data;

export const updateProfileName = async (name) => (await api.put("/profile", { name })).data;

export const changePassword = async (payload) => (await api.post("/profile/password", payload)).data;

/** The logged-in person: { name, email, ... }. */
export const useProfile = () => useQuery(PROFILE_KEY, getProfile, { staleTime: 5 * 60 * 1000 });

/** Name to show: the saved name, else the part of the email before "@". */
export const displayName = (profile, user) =>
  profile?.name || String(profile?.email || user?.email || "").split("@")[0] || "You";
