"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  isAuthRejection,
  loginRequest,
  logoutRequest,
  meRequest,
  refreshRequest,
} from "@/service/authApi";
import {
  disableBiometricLogin,
  enableBiometricLogin,
  hasSavedCredentials,
  isBiometricAvailable,
  isBiometricLoginEnabled,
  isBiometricSupported,
  loginWithBiometric,
  updateBiometricSession,
} from "@/service/biometricAuth";
import { clearHomeWidget } from "@/service/homeWidget";
import {
  clearSession,
  getSession,
  loadStoredSession,
  repersistSession,
  setSession,
  subscribeSession,
} from "@/utils/authSession";

// Remembers that we already asked "Enable fingerprint login?" on this device,
// so the question only comes up after the first password login.
const OFFER_SEEN_KEY = "cma.biometric.offerSeen";

const AuthContext = createContext(null);

const offerSeen = () => {
  try {
    return localStorage.getItem(OFFER_SEEN_KEY) === "1";
  } catch {
    return true;
  }
};

const markOfferSeen = () => {
  try {
    localStorage.setItem(OFFER_SEEN_KEY, "1");
  } catch {
    // Ignore: worst case we ask again next time.
  }
};

const networkMessage = "No internet. Check your connection and try again.";

export const AuthProvider = ({ children }) => {
  // "loading" until we've read storage and checked the device.
  const [status, setStatus] = useState("loading");
  const [user, setUser] = useState(null);

  const [biometric, setBiometric] = useState({
    supported: false, // native app with the plugin
    available: false, // + fingerprint enrolled on the phone
    enabled: false, // + user turned it on and a session is stored
  });
  const [offerBiometric, setOfferBiometric] = useState(false);
  // True right after the logout button: the login screen then waits for a tap
  // instead of popping the fingerprint prompt straight back up.
  const [justLoggedOut, setJustLoggedOut] = useState(false);

  // Mirror the token store into React state. It changes on login, refresh,
  // logout, and when a refresh is rejected (-> back to the login screen).
  useEffect(
    () =>
      subscribeSession((session) => {
        setUser(session?.user ?? null);
        setStatus(session ? "authenticated" : "unauthenticated");

        if (!session) {
          // An expired session also clears the stored fingerprint session.
          hasSavedCredentials().then((enabled) =>
            setBiometric((prev) => ({ ...prev, enabled })),
          );
        }
      }),
    [],
  );

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const stored = loadStoredSession();
      const supported = isBiometricSupported();
      const available = supported && (await isBiometricAvailable());
      const enabled = available && (await hasSavedCredentials());

      if (cancelled) {
        return;
      }

      setBiometric({ supported, available, enabled });
      setUser(stored?.user ?? null);
      // Expired access tokens are refreshed by the API interceptor on first use.
      setStatus(stored ? "authenticated" : "unauthenticated");
    };

    init();

    return () => {
      cancelled = true;
    };
  }, []);

  const refreshBiometricState = useCallback(async () => {
    const supported = isBiometricSupported();
    const available = supported && (await isBiometricAvailable());
    const enabled = available && (await hasSavedCredentials());

    setBiometric({ supported, available, enabled });
    return { supported, available, enabled };
  }, []);

  const loginWithPassword = useCallback(
    async (email, password) => {
      const session = await loginRequest(email, password);

      // With fingerprint login on, the stored copy becomes this new session.
      setSession(session, { syncBiometric: true });
      setJustLoggedOut(false);

      const { available, enabled } = await refreshBiometricState();

      if (available && !enabled && !offerSeen()) {
        setOfferBiometric(true);
      }

      return session;
    },
    [refreshBiometricState],
  );

  /**
   * Fingerprint prompt -> stored session -> validated with the backend.
   * Expired access token: refresh it. Refresh rejected: clear the stored
   * session and fall back to password login.
   *
   * @returns {Promise<{ok: boolean, message?: string}>}
   */
  const loginWithFingerprint = useCallback(async () => {
    let failure = null;
    const stored = await loginWithBiometric({
      onError: (message) => {
        failure = message;
      },
    });

    if (!stored) {
      await refreshBiometricState();
      return { ok: false, message: failure };
    }

    try {
      const { user: verifiedUser } = await meRequest(stored.accessToken);

      setSession({ ...stored, user: verifiedUser ?? stored.user });
      setJustLoggedOut(false);
      return { ok: true };
    } catch (error) {
      if (!isAuthRejection(error)) {
        return { ok: false, message: networkMessage };
      }
    }

    // Access token expired: try the refresh token.
    try {
      const session = await refreshRequest(stored.refreshToken);

      setSession(session, { syncBiometric: true });
      setJustLoggedOut(false);
      return { ok: true };
    } catch (error) {
      if (!isAuthRejection(error)) {
        return { ok: false, message: networkMessage };
      }

      await disableBiometricLogin();
      setBiometric((prev) => ({ ...prev, enabled: false }));

      return {
        ok: false,
        message: "Your fingerprint login has ended. Log in with your password once to turn it back on.",
      };
    }
  }, [refreshBiometricState]);

  /** Settings toggle. Returns { ok, message }. */
  const setBiometricEnabled = useCallback(
    async (on) => {
      markOfferSeen();
      setOfferBiometric(false);

      if (!on) {
        await disableBiometricLogin();
        repersistSession(); // back to localStorage: stay logged in
        setBiometric((prev) => ({ ...prev, enabled: false }));
        return { ok: true };
      }

      const session = getSession();
      const result = await enableBiometricLogin(session?.user?.email, session);

      if (result.ok) {
        repersistSession(); // move to sessionStorage: app restart needs fingerprint
        setBiometric((prev) => ({ ...prev, enabled: true }));
      }

      return result;
    },
    [],
  );

  const dismissBiometricOffer = useCallback(() => {
    markOfferSeen();
    setOfferBiometric(false);
  }, []);

  const logout = useCallback(async () => {
    const session = getSession();
    setOfferBiometric(false);
    setJustLoggedOut(true);

    // Fingerprint login on: keep the session in the secure store and leave it
    // alive on the server, so the fingerprint can open the app again. Revoking
    // it here would kill the stored refresh token too.
    if (isBiometricLoginEnabled()) {
      await updateBiometricSession(session);
      clearSession();
      return;
    }

    clearSession();
    clearHomeWidget();

    if (session?.accessToken) {
      logoutRequest(session.accessToken).catch(() => {});
    }
  }, []);

  const value = useMemo(
    () => ({
      status,
      user,
      biometric,
      offerBiometric,
      justLoggedOut,
      loginWithPassword,
      loginWithFingerprint,
      setBiometricEnabled,
      dismissBiometricOffer,
      logout,
    }),
    [
      status,
      user,
      biometric,
      justLoggedOut,
      offerBiometric,
      loginWithPassword,
      loginWithFingerprint,
      setBiometricEnabled,
      dismissBiometricOffer,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
};
