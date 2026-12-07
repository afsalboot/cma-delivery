import { NextResponse } from "next/server";

import { signInWithPassword } from "@/server/lib/auth";

// POST { email, password } -> { accessToken, refreshToken, expiresAt, user }
export const POST = async (request) => {
  try {
    const { email, password } = await request.json().catch(() => ({}));

    if (!email || !password) {
      return NextResponse.json(
        { message: "Enter your email and password" },
        { status: 400 },
      );
    }

    const session = await signInWithPassword(String(email).trim(), String(password));

    if (!session) {
      return NextResponse.json(
        { message: "Wrong email or password" },
        { status: 401 },
      );
    }

    return NextResponse.json(session);
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
};
