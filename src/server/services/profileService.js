import { db } from "../lib/supabase";
import { signInWithPassword } from "../lib/auth";

// The logged-in person's profile: the name is kept in Supabase Auth
// (user_metadata.full_name), the email and password are the login.

const toProfile = (user) => ({
  id: user.id,
  email: user.email || "",
  name: String(user.user_metadata?.full_name || "").trim(),
  createdAt: user.created_at || null,
  lastLoginAt: user.last_sign_in_at || null,
});

const loadUser = async (id) => {
  const { data, error } = await db().auth.admin.getUserById(id);

  if (error || !data?.user) {
    throw new Error("Couldn't load your profile. Log in again.");
  }

  return data.user;
};

export const getProfileService = async (id) => toProfile(await loadUser(id));

export const updateProfileNameService = async (id, name) => {
  const clean = String(name || "").trim().replace(/\s+/g, " ");

  if (!clean) {
    throw new Error("Enter your name.");
  }

  if (clean.length > 60) {
    throw new Error("Keep the name under 60 letters.");
  }

  const user = await loadUser(id);
  const { data, error } = await db().auth.admin.updateUserById(id, {
    user_metadata: { ...(user.user_metadata || {}), full_name: clean },
  });

  if (error) {
    throw new Error("Couldn't save your name. Try again.");
  }

  return toProfile(data.user);
};

export const changePasswordService = async (id, { currentPassword, newPassword }) => {
  const next = String(newPassword || "");

  if (!currentPassword) {
    throw Object.assign(new Error("Enter your current password."), { field: "currentPassword" });
  }

  if (next.length < 8) {
    throw Object.assign(new Error("Use at least 8 characters."), { field: "newPassword" });
  }

  if (next === currentPassword) {
    throw Object.assign(new Error("The new password is the same as the old one."), { field: "newPassword" });
  }

  const user = await loadUser(id);
  const check = await signInWithPassword(user.email, String(currentPassword));

  if (check?.failure === "rate_limited") {
    throw new Error("Too many tries. Wait a few minutes, then try again.");
  }

  if (!check || check.failure) {
    throw Object.assign(new Error("Current password is wrong."), { field: "currentPassword" });
  }

  const { error } = await db().auth.admin.updateUserById(id, { password: next });

  if (error) {
    throw new Error(/weak|pwned|leaked/i.test(error.message || "") ? "This password is too easy to guess. Pick another." : "Couldn't change the password. Try again.");
  }

  return { ok: true };
};
