import { NextResponse } from "next/server";

import { bearerToken, verifyAccessToken } from "@/server/lib/auth";
import { changePasswordService } from "@/server/services/profileService";

// POST { currentPassword, newPassword } -> { ok }
export const POST = async (request) => {
  try {
    const user = await verifyAccessToken(bearerToken(request));
    if (!user) return NextResponse.json({ message: "You are logged out. Log in again." }, { status: 401 });

    const body = await request.json().catch(() => ({}));

    return NextResponse.json(await changePasswordService(user.id, body));
  } catch (error) {
    return NextResponse.json({ message: error.message, field: error.field }, { status: 400 });
  }
};
