import { NextResponse } from "next/server";
import {
  createAdminSessionToken,
  getAdminCookieOptions,
  verifyAdminPassword,
} from "@/lib/auth";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = await enforceRateLimit("admin-login", ip, 10, 900, {
      failClosed: true,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please try again in 15 minutes." },
        { status: 429 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      password?: string;
    };

    if (!body.password || !verifyAdminPassword(body.password)) {
      return NextResponse.json(
        { error: "Incorrect password." },
        { status: 401 }
      );
    }

    const token = await createAdminSessionToken();
    const isHttps =
      request.headers.get("x-forwarded-proto") === "https" ||
      request.url.startsWith("https://");
    const response = NextResponse.json({ ok: true });
    response.cookies.set(getAdminCookieOptions().name, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: getAdminCookieOptions().maxAge,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "Failed to process login." },
      { status: 500 }
    );
  }
}
