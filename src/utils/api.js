import axios from "axios";

import {
  getSession,
  isSessionExpiring,
  refreshCurrentSession,
} from "./authSession";

const api = axios.create({
  baseURL: "/api",
});

// Attach the access token, refreshing it first if it is about to expire.
api.interceptors.request.use(async (config) => {
  // The phone knows it has no connection: fail at once (saves fall back to
  // the phone) instead of waiting for the request to time out.
  if (config.method !== "get" && typeof navigator !== "undefined" && navigator.onLine === false) {
    const offline = new Error("Network Error");
    offline.code = "ERR_NETWORK";
    offline.config = config;
    throw offline;
  }

  let session = getSession();

  if (session && isSessionExpiring(session)) {
    try {
      session = await refreshCurrentSession();
    } catch {
      // Send anyway; a 401 below decides what happens next.
      session = getSession();
    }
  }

  if (session?.accessToken) {
    config.headers.Authorization = `Bearer ${session.accessToken}`;
  }

  return config;
});

// On a 401, refresh once and retry. If that fails, the session is expired and
// AuthContext switches to the login screen.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error;

    // Not logged in (or already retried): nothing to refresh.
    if (
      response?.status !== 401 ||
      !config ||
      config._authRetried ||
      !getSession()
    ) {
      throw error;
    }

    config._authRetried = true;

    const session = await refreshCurrentSession();
    config.headers.Authorization = `Bearer ${session.accessToken}`;

    return api(config);
  },
);

export default api;
