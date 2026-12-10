import { NextResponse } from "next/server";

import { signInWithPassword } from "@/server/lib/auth";

const fail = (message, status) => NextResponse.json({ message }, { status });

// POST { email, password } -> { accessToken, refreshToken, expiresAt, user }
export const POST = async (request) => {
  try {
    const { email, password } = await request.json().catch(() => ({}));

    if (!email || !password) {
      return fail("Enter your email and password.", 400);
    }

    const session = await signInWithPassword(String(email).trim(), String(password));

    if (!session) {
      return fail("Email or password is wrong. Check both and try again.", 401);
    }

    if (session.failure === "rate_limited") {
      return fail("Too many login tries. Wait a few minutes, then try again.", 429);
    }

    if (session.failure === "not_confirmed") {
      return fail("This email isn't confirmed yet. Open the link in your email first.", 403);
    }

    return NextResponse.json(session);
  } catch (error) {
    console.error("Login failed", error);
    return fail("The server had a problem logging you in. Try again in a minute.", 500);
  }
};
