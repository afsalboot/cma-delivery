import axios from "axios";

// Auth endpoints. Uses a bare axios instance on purpose: the shared `api`
// instance has auth interceptors that call these functions, and routing these
// through it would cause refresh loops.
const authHttp = axios.create({ baseURL: "/api/auth" });

const bearer = (accessToken) => ({
  headers: { Authorization: `Bearer ${accessToken}` },
});

// -> { accessToken, refreshToken, expiresAt, user: { id, email } }
export const loginRequest = async (email, password) => {
  const res = await authHttp.post("/login", { email, password });
  return res.data;
};

// -> a new session (the old refresh token is used up).
export const refreshRequest = async (refreshToken) => {
  const res = await authHttp.post("/refresh", { refreshToken });
  return res.data;
};

// -> { user } if the access token is still valid; throws a 401 otherwise.
export const meRequest = async (accessToken) => {
  const res = await authHttp.get("/me", bearer(accessToken));
  return res.data;
};

export const logoutRequest = async (accessToken) => {
  await authHttp.post("/logout", null, bearer(accessToken));
};

// True when the server definitively rejected the credentials (as opposed to a
// network failure, where we should keep the session and let the user retry).
export const isAuthRejection = (error) =>
  [400, 401, 403].includes(error?.response?.status);
