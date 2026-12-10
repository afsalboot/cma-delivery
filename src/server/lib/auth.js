import { createClient } from "@supabase/supabase-js";

// Supabase Auth helpers (email + password). Server-only.
//
// These deliberately use their own Supabase clients, never the shared `db()`
// client: signing in on a client makes it send that user's JWT on later
// queries, which would silently drop the service-role privileges `db()` needs.

const authKey = () =>
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY;

const newAuthClient = () => {
  const url = process.env.SUPABASE_URL;
  const key = authKey();

  if (!url || !key) {
    throw new Error("Please add SUPABASE_URL and a Supabase API key");
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
};

// One long-lived client for token verification only (it caches the project's
// JWKS so most checks happen locally). Never call sign-in methods on it.
let verifier = null;

const verifierClient = () => {
  if (!verifier) {
    verifier = newAuthClient();
  }

  return verifier;
};

// Shape returned to the browser for every successful login / refresh.
export const toSessionPayload = (session) => ({
  accessToken: session.access_token,
  refreshToken: session.refresh_token,
  // Seconds since epoch.
  expiresAt: session.expires_at,
  user: {
    id: session.user?.id,
    email: session.user?.email,
  },
});

export const signInWithPassword = async (email, password) => {
  const { data, error } = await newAuthClient().auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data?.session) {
    // Tell "too many tries" and "not confirmed" apart from a wrong password.
    const code = error?.code || "";
    if (error?.status === 429 || /rate_limit|too_many/i.test(code)) return { failure: "rate_limited" };
    if (/email_not_confirmed/i.test(code)) return { failure: "not_confirmed" };
    return null;
  }

  return toSessionPayload(data.session);
};

// True when an account uses this email. Used only after a failed login, to
// tell the user whether the email or the password is the wrong one.
export const emailHasAccount = async (email) => {
  const wanted = String(email).trim().toLowerCase();
  const { db } = await import("./supabase");

  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await db().auth.admin.listUsers({ page, perPage: 200 });
    if (error) return null;
    const users = data?.users || [];
    if (users.some((user) => user.email?.toLowerCase() === wanted)) return true;
    if (users.length < 200) return false;
  }

  return null;
};

// Supabase rotates refresh tokens: the old one stops working once used, so the
// caller must keep the new one it gets back.
export const refreshSession = async (refreshToken) => {
  const { data, error } = await newAuthClient().auth.refreshSession({
    refresh_token: refreshToken,
  });

  if (error || !data?.session) {
    return null;
  }

  return toSessionPayload(data.session);
};

// Verified tokens, kept until they expire. getClaims verifies locally with
// asymmetric keys, but projects on the legacy shared secret fall back to a
// network call to Supabase Auth on every request; this avoids repeating it
// for the same token (the app sends the same token for up to an hour).
const verifiedTokens = new Map();
const MAX_CACHED_TOKENS = 500;

// Returns { id, email } for a valid, unexpired access token, otherwise null.
export const verifyAccessToken = async (accessToken) => {
  if (!accessToken) {
    return null;
  }

  const nowSeconds = Date.now() / 1000;
  const cached = verifiedTokens.get(accessToken);

  if (cached) {
    if (cached.exp > nowSeconds) {
      return cached.user;
    }

    verifiedTokens.delete(accessToken);
  }

  try {
    const { data, error } = await verifierClient().auth.getClaims(accessToken);

    if (error || !data?.claims?.sub) {
      return null;
    }

    const user = { id: data.claims.sub, email: data.claims.email || null };
    const exp = Number(data.claims.exp || 0);

    if (exp > nowSeconds) {
      if (verifiedTokens.size >= MAX_CACHED_TOKENS) {
        // Drop the oldest entry (Maps keep insertion order).
        verifiedTokens.delete(verifiedTokens.keys().next().value);
      }

      verifiedTokens.set(accessToken, { user, exp });
    }

    return user;
  } catch {
    return null;
  }
};

/** Forget a token (call on logout so it stops working here immediately). */
export const forgetAccessToken = (accessToken) => verifiedTokens.delete(accessToken);

// Revokes the session behind this access token (its refresh token stops working).
export const revokeSession = async (accessToken) => {
  const url = process.env.SUPABASE_URL;
  const secret =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !secret || !accessToken) {
    return;
  }

  const admin = createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  await admin.auth.admin.signOut(accessToken, "local");
};

export const bearerToken = (request) => {
  const header = request.headers.get("authorization") || "";
  const [scheme, token] = header.split(" ");

  return scheme?.toLowerCase() === "bearer" && token ? token : null;
};
