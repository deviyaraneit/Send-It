import { NextResponse } from "next/server";
import { MEMBER_COOKIE_NAME } from "@/lib/member-session";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(MEMBER_COOKIE_NAME, "", { path: "/", maxAge: 0 });
  return response;
}
