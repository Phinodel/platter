import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "guest";
const ONE_YEAR = 60 * 60 * 24 * 365;

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  if (!request.cookies.has(COOKIE)) {
    response.cookies.set(COOKIE, crypto.randomUUID(), { path: "/", httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: ONE_YEAR });
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|skills.md|icon-|apple-icon|manifest.webmanifest|api/v1).*)"],
};
