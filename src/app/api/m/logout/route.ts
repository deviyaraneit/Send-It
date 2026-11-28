import { NextResponse } from "next/server";
import { createSupabaseServerAuthClient } from "@/lib/supabase-server-auth";

export async function POST() {
  try {
    const supabase = await createSupabaseServerAuthClient();
    await supabase.auth.signOut();
  } catch {
    // Ignore sign-out errors if session already expired
  }
  return NextResponse.json({ ok: true });
}
