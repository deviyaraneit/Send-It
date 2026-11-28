import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from "@/lib/auth";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const response = NextResponse.next();

  // Prevent search indexing on private member and admin routes
  if (
    pathname.startsWith("/m") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api")
  ) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  // Gate /admin routes (except /admin/login) and /api/admin/* (except /api/admin/login)
  if (
    pathname.startsWith("/admin") &&
    !pathname.startsWith("/admin/login")
  ) {
    const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
    const valid = await verifyAdminSessionToken(token);
    if (!valid) {
      const loginUrl = new URL("/admin/login", request.url);
      return NextResponse.redirect(loginUrl);
    }
  }

  if (
    pathname.startsWith("/api/admin") &&
    !pathname.startsWith("/api/admin/login") &&
    !pathname.startsWith("/api/admin/logout")
  ) {
    const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
    const valid = await verifyAdminSessionToken(token);
    if (!valid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  return response;
}

export const config = {
  matcher: ["/m/:path*", "/admin/:path*", "/api/:path*"],
};
