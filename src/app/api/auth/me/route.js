import { NextResponse } from "next/server";

import { bearerToken, verifyAccessToken } from "@/server/lib/auth";

// GET -> { user } for a valid Bearer token, 401 otherwise.
export const GET = async (request) => {
  const user = await verifyAccessToken(bearerToken(request));

  if (!user) {
    return NextResponse.json({ message: "You are logged out. Log in again." }, { status: 401 });
  }

  return NextResponse.json({ user });
};
