import { NextResponse } from "next/server";

import { bearerToken, verifyAccessToken } from "@/server/lib/auth";
import { getProfileService, updateProfileNameService } from "@/server/services/profileService";

const who = async (request) => verifyAccessToken(bearerToken(request));
const fail = (error, status = 400) => NextResponse.json({ message: error.message, field: error.field }, { status });

// GET -> { id, email, name, createdAt, lastLoginAt }
export const GET = async (request) => {
  try {
    const user = await who(request);
    if (!user) return fail(new Error("You are logged out. Log in again."), 401);

    return NextResponse.json(await getProfileService(user.id));
  } catch (error) {
    return fail(error, 500);
  }
};

// PUT { name } -> profile
export const PUT = async (request) => {
  try {
    const user = await who(request);
    if (!user) return fail(new Error("You are logged out. Log in again."), 401);

    const { name } = await request.json().catch(() => ({}));

    return NextResponse.json(await updateProfileNameService(user.id, name));
  } catch (error) {
    return fail(error);
  }
};
