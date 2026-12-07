import { Capacitor } from "@capacitor/core";

// Fingerprint / Face ID login on top of the normal email + password login.
//
// What is stored: the Supabase session (access + refresh token) as JSON, in the
// Android Keystore / iOS Keychain via @capgo/capacitor-native-biometric. The
// password is never stored. Access to it is gated by `verifyIdentity`.
//
// On the web (or in an older APK built without the plugin) every function is a
// safe no-op, so the fingerprint UI simply stays hidden.

// Keychain/Keystore entry name. Matches the app id in capacitor.config.ts.
const CREDENTIAL_SERVER = "com.cma.delivery";

// Local flag so we can decide synchronously (e.g. where to persist the session)
// without a round trip to native code.
const ENABLED_KEY = "cma.biometric.enabled";

// Plugin error codes (BiometricAuthError in the plugin's definitions).
const ERROR = {
  BIOMETRICS_UNAVAILABLE: 1,
  USER_LOCKOUT: 2,
  BIOMETRICS_NOT_ENROLLED: 3,
  USER_TEMPORARY_LOCKOUT: 4,
  AUTHENTICATION_FAILED: 10,
  APP_CANCEL: 11,
  PASSCODE_NOT_SET: 14,
  SYSTEM_CANCEL: 15,
  USER_CANCEL: 16,
  USER_FALLBACK: 17,
  NO_PROTECTED_CREDENTIALS_FOUND: 21,
};

const SILENT_ERRORS = new Set([
  ERROR.APP_CANCEL,
  ERROR.SYSTEM_CANCEL,
  ERROR.USER_CANCEL,
  ERROR.USER_FALLBACK,
]);

// Loaded lazily so the web bundle / server render never touches native code.
// Returns the module, NOT the plugin: a Capacitor plugin proxy answers every
// property (including `then`), so resolving a promise with it hangs forever.
const loadPlugin = () => import("@capgo/capacitor-native-biometric");

const readFlag = () => {
  try {
    return localStorage.getItem(ENABLED_KEY) === "1";
  } catch {
    return false;
  }
};

const writeFlag = (enabled) => {
  try {
    if (enabled) {
      localStorage.setItem(ENABLED_KEY, "1");
    } else {
      localStorage.removeItem(ENABLED_KEY);
    }
  } catch {
    // Storage unavailable: nothing to remember.
  }
};

/**
 * True only inside the native app when this build includes the plugin.
 * Synchronous, so it is safe to use for deciding whether to render UI.
 */
export const isBiometricSupported = () =>
  typeof window !== "undefined" &&
  Capacitor.isNativePlatform() &&
  Capacitor.isPluginAvailable("NativeBiometric");

/** Synchronous: has the user turned fingerprint login on on this device? */
export const isBiometricLoginEnabled = () => isBiometricSupported() && readFlag();

/**
 * Turns a plugin error into a message for the user.
 * Returns null when the user simply cancelled (show nothing).
 */
export const describeBiometricError = (error) => {
  const code = Number(error?.code);

  if (SILENT_ERRORS.has(code)) {
    return null;
  }

  switch (code) {
    case ERROR.USER_TEMPORARY_LOCKOUT:
      return "Too many tries. Wait 30 seconds, or log in with your password.";
    case ERROR.USER_LOCKOUT:
      return "Fingerprint is locked after too many tries. Unlock your phone with its PIN, then try again, or use your password.";
    case ERROR.BIOMETRICS_NOT_ENROLLED:
      return "No fingerprint is set up on this phone. Add one in phone settings.";
    case ERROR.PASSCODE_NOT_SET:
      return "Set a screen lock on this phone first.";
    case ERROR.BIOMETRICS_UNAVAILABLE:
      return "Fingerprint isn't available on this phone right now.";
    case ERROR.AUTHENTICATION_FAILED:
      return "Fingerprint not recognised. Try again or use your password.";
    case ERROR.NO_PROTECTED_CREDENTIALS_FOUND:
      return "Fingerprint login was reset. Log in with your password.";
    default:
      return "Fingerprint check didn't work. Log in with your password.";
  }
};

/**
 * Does the device support biometrics AND have at least one enrolled?
 * (A PIN alone does not count; we want a real fingerprint / face.)
 */
export const isBiometricAvailable = async () => {
  if (!isBiometricSupported()) {
    return false;
  }

  try {
    const { NativeBiometric } = await loadPlugin();
    const result = await NativeBiometric.isAvailable({ useFallback: false });
    return Boolean(result?.isAvailable);
  } catch {
    return false;
  }
};

/** Fingerprint login is on AND the secure store actually holds a session. */
export const hasSavedCredentials = async () => {
  if (!isBiometricLoginEnabled()) {
    return false;
  }

  try {
    const { NativeBiometric } = await loadPlugin();
    const { isSaved } = await NativeBiometric.isCredentialsSaved({
      server: CREDENTIAL_SERVER,
    });

    if (!isSaved) {
      writeFlag(false);
    }

    return Boolean(isSaved);
  } catch {
    return false;
  }
};

const verify = async (NativeBiometric, overrides = {}) =>
  NativeBiometric.verifyIdentity({
    reason: "Log in to CMA Delivery",
    title: "Log in to CMA Delivery",
    subtitle: "Use your fingerprint",
    negativeButtonText: "Use password",
    // Lets the user fall back to the phone PIN, e.g. after a lockout.
    useFallback: true,
    maxAttempts: 5,
    ...overrides,
  });

const save = (NativeBiometric, email, session) =>
  NativeBiometric.setCredentials({
    username: email || "",
    password: JSON.stringify(session),
    server: CREDENTIAL_SERVER,
  });

/**
 * Call after a successful password login when the user agrees.
 * Confirms the fingerprint once, then stores the session securely.
 * Never pass the password here; only the token session.
 *
 * @param {string} email
 * @param {{accessToken: string, refreshToken: string, expiresAt: number, user: object}} session
 * @returns {Promise<{ok: true} | {ok: false, message: string | null}>}
 */
export const enableBiometricLogin = async (email, session) => {
  if (!isBiometricSupported()) {
    return { ok: false, message: "Fingerprint login only works in the Android app." };
  }

  if (!session?.refreshToken) {
    return { ok: false, message: "Log in again, then turn on fingerprint login." };
  }

  try {
    const { NativeBiometric } = await loadPlugin();

    await verify(NativeBiometric, {
      reason: "Confirm to turn on fingerprint login",
      title: "Turn on fingerprint login",
      subtitle: "Touch the sensor to confirm",
      negativeButtonText: "Cancel",
    });
    await save(NativeBiometric, email, session);
    writeFlag(true);

    return { ok: true };
  } catch (error) {
    return { ok: false, message: describeBiometricError(error) };
  }
};

/**
 * Keeps the stored session current. Supabase rotates refresh tokens, so the
 * copy in the secure store must be replaced every time the session refreshes.
 * No prompt is shown.
 */
export const updateBiometricSession = async (session) => {
  if (!isBiometricLoginEnabled() || !session?.refreshToken) {
    return;
  }

  try {
    const { NativeBiometric } = await loadPlugin();
    await save(NativeBiometric, session.user?.email, session);
  } catch (error) {
    console.error("Could not update fingerprint login session", error);
  }
};

/**
 * Shows the fingerprint / Face ID prompt, then reads the stored session.
 *
 * @param {{onError?: (message: string) => void}} [options]
 *   onError is called with a user-facing message for real failures
 *   (lockout, missing credentials, ...). It is NOT called when the user cancels.
 * @returns {Promise<{accessToken, refreshToken, expiresAt, user} | null>}
 */
export const loginWithBiometric = async ({ onError } = {}) => {
  if (!isBiometricSupported()) {
    return null;
  }

  let NativeBiometric;

  try {
    ({ NativeBiometric } = await loadPlugin());
    await verify(NativeBiometric);
  } catch (error) {
    const message = describeBiometricError(error);

    if (message) {
      onError?.(message);
    }

    return null;
  }

  try {
    const { password } = await NativeBiometric.getCredentials({
      server: CREDENTIAL_SERVER,
    });
    const session = JSON.parse(password);

    if (!session?.refreshToken) {
      throw new Error("Stored session is incomplete");
    }

    return session;
  } catch {
    // Missing or corrupt entry: reset so we stop offering fingerprint login.
    await disableBiometricLogin();
    onError?.("Fingerprint login was reset. Log in with your password.");
    return null;
  }
};

/** Deletes the stored session and turns fingerprint login off. Call on logout. */
export const disableBiometricLogin = async () => {
  writeFlag(false);

  if (!isBiometricSupported()) {
    return;
  }

  try {
    const { NativeBiometric } = await loadPlugin();
    await NativeBiometric.deleteCredentials({ server: CREDENTIAL_SERVER });
  } catch {
    // Nothing stored (or already gone): that's the state we want anyway.
  }
};
