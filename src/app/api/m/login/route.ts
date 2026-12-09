import { NextResponse } from "next/server";
import { usernameMatches, normalizeUsername } from "@/lib/member-login";
import { createMemberSessionToken, getMemberCookieOptions, MEMBER_COOKIE_NAME } from "@/lib/member-session";
import { normalizePhone } from "@/lib/phone";
import { getSupabaseAdmin } from "@/lib/supabase";

const GENERIC_ERROR = "Username or contact number is incorrect.";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      username?: string;
      password?: string;
    };
    const username = normalizeUsername(String(body.username ?? ""));
    const phone = normalizePhone(String(body.password ?? ""));

    if (!username || !phone.valid) {
      return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const { data: members, error } = await supabase
      .from("members")
      .select("id, name")
      .eq("phone", phone.phone)
      .eq("active", true);

    if (error) {
      return NextResponse.json({ error: "Could not sign in. Try again." }, { status: 500 });
    }

    const matched = (members ?? []).filter((m) => usernameMatches(m.name, username));
    if (matched.length === 0) {
      return NextResponse.json({ error: GENERIC_ERROR }, { status: 401 });
    }

    const token = await createMemberSessionToken(matched.map((m) => m.id));
    const response = NextResponse.json({ ok: true });
    response.cookies.set(MEMBER_COOKIE_NAME, token, getMemberCookieOptions());
    return response;
  } catch {
    return NextResponse.json({ error: "Could not sign in. Try again." }, { status: 500 });
  }
}
