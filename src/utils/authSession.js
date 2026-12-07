import { isAuthRejection, refreshRequest } from "@/service/authApi";
import {
  disableBiometricLogin,
  isBiometricLoginEnabled,
  updateBiometricSession,
} from "@/service/biometricAuth";

// In-memory session + persistence + token refresh, shared by the axios
// interceptors (src/utils/api.js) and AuthContext.
//
// Where the session is persisted:
// - Fingerprint login OFF: localStorage, so the user stays logged in.
// - Fingerprint login ON (native app): sessionStorage only. It survives page
//   reloads but not an app restart, so reopening the app asks for the
//   fingerprint. The long-lived copy lives in the Keystore/Keychain.

const STORAGE_KEY = "cma.auth.session";

// Refresh a little before the access token actually expires.
const EXPIRY_MARGIN_SECONDS = 60;

let current = null;
let refreshing = null;
const listeners = new Set();

const safeStorage = (name) => {
  try {
    return typeof window === "undefined" ? null : window[name];
  } catch {
    return null;
  }
};

const persist = (session) => {
  const local = safeStorage("localStorage");
  const tab = safeStorage("sessionStorage");
  const [target, other] = isBiometricLoginEnabled() ? [tab, local] : [local, tab];

  try {
    other?.removeItem(STORAGE_KEY);

    if (session) {
      target?.setItem(STORAGE_KEY, JSON.stringify(session));
    } else {
      target?.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage full / blocked: the session still works in memory.
  }
};

const notify = () => listeners.forEach((listener) => listener(current));

export const getSession = () => current;

export const subscribeSession = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Reads a session saved by a previous visit (or this tab before a reload). */
export const loadStoredSession = () => {
  for (const name of ["sessionStorage", "localStorage"]) {
    try {
      const raw = safeStorage(name)?.getItem(STORAGE_KEY);

      if (raw) {
        const session = JSON.parse(raw);

        if (session?.accessToken && session?.refreshToken) {
          current = session;
          return session;
        }
      }
    } catch {
      // Corrupt entry: ignore it.
    }
  }

  return null;
};

/**
 * @param {object} session
 * @param {{syncBiometric?: boolean}} [options] also replace the copy in the
 *   secure store (needed after every refresh because refresh tokens rotate).
 */
export const setSession = (session, { syncBiometric = false } = {}) => {
  current = session;
  persist(session);

  if (syncBiometric) {
    updateBiometricSession(session);
  }

  notify();
};

/** Re-saves the current session in the right storage (after toggling fingerprint). */
export const repersistSession = () => persist(current);

export const clearSession = () => {
  current = null;
  refreshing = null;
  persist(null);
  notify();
};

export const isSessionExpiring = (session = current) =>
  Boolean(session?.expiresAt) &&
  session.expiresAt - Date.now() / 1000 < EXPIRY_MARGIN_SECONDS;

/**
 * Called when the refresh token itself is rejected: the user must log in with
 * their password again, and the stored fingerprint session is useless too.
 */
export const expireSession = async () => {
  await disableBiometricLogin();
  clearSession();
};

/**
 * Exchanges the refresh token for a new session. Concurrent callers share one
 * request (Supabase refresh tokens are single-use, so two parallel refreshes
 * would invalidate each other).
 *
 * Throws on failure. If the server rejected the token, the session is expired
 * first; on network errors the session is kept so the user can retry.
 */
export const refreshCurrentSession = () => {
  if (refreshing) {
    return refreshing;
  }

  const refreshToken = current?.refreshToken;

  if (!refreshToken) {
    return Promise.reject(new Error("Not logged in"));
  }

  refreshing = refreshRequest(refreshToken)
    .then((session) => {
      setSession(session, { syncBiometric: true });
      return session;
    })
    .catch(async (error) => {
      if (isAuthRejection(error)) {
        await expireSession();
      }

      throw error;
    })
    .finally(() => {
      refreshing = null;
    });

  return refreshing;
};
