import { NextResponse } from "next/server";

import { bearerToken, forgetAccessToken, revokeSession } from "@/server/lib/auth";

// POST -> revokes the caller's session server-side. Always succeeds from the
// client's point of view: it clears its own tokens either way.
export const POST = async (request) => {
  const token = bearerToken(request);

  forgetAccessToken(token);

  try {
    await revokeSession(token);
  } catch (error) {
    console.error("Logout revoke failed", error);
  }

  return NextResponse.json({ success: true });
};
