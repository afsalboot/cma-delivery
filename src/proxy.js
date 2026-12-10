import { NextResponse } from "next/server";

import { bearerToken, verifyAccessToken } from "@/server/lib/auth";

// Every /api route needs a valid Supabase access token
// (`Authorization: Bearer <token>`), except the routes that hand tokens out.
const PUBLIC_API_ROUTES = new Set(["/api/auth/login", "/api/auth/refresh"]);

export async function proxy(request) {
  const { pathname } = request.nextUrl;

  if (request.method === "OPTIONS" || PUBLIC_API_ROUTES.has(pathname)) {
    return NextResponse.next();
  }

  const user = await verifyAccessToken(bearerToken(request));

  if (!user) {
    return NextResponse.json({ message: "You are logged out. Log in again." }, { status: 401 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: "/api/:path*",
};
