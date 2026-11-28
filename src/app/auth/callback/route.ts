import { NextResponse } from "next/server";
import { createSupabaseServerAuthClient } from "@/lib/supabase-server-auth";

function getSafeNextPath(raw: string | null): string {
  if (!raw) return "/m";
  if (raw.startsWith("/m") && !raw.startsWith("//")) {
    return raw;
  }
  return "/m";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const nextPath = getSafeNextPath(url.searchParams.get("next"));

  if (code) {
    const supabase = await createSupabaseServerAuthClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(nextPath, url.origin));
    }
  }

  return NextResponse.redirect(
    new URL(`/m/login?error=auth_failed&next=${encodeURIComponent(nextPath)}`, url.origin)
  );
}
