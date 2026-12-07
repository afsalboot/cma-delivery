import { NextResponse } from "next/server";

import { refreshSession } from "@/server/lib/auth";

// POST { refreshToken } -> a new session. The old refresh token is used up.
export const POST = async (request) => {
  try {
    const { refreshToken } = await request.json().catch(() => ({}));

    if (!refreshToken) {
      return NextResponse.json({ message: "Missing refresh token" }, { status: 400 });
    }

    const session = await refreshSession(String(refreshToken));

    if (!session) {
      return NextResponse.json(
        { message: "Session expired. Please log in again." },
        { status: 401 },
      );
    }

    return NextResponse.json(session);
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
};
