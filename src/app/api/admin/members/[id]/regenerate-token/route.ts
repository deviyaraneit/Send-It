import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getPublicBaseUrl } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase";
import { generateMemberToken } from "@/lib/tokens";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const newToken = generateMemberToken();
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("members")
    .update({ token: newToken })
    .eq("id", id)
    .select("id, token")
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  const origin = new URL(request.url).origin;
  const baseUrl = getPublicBaseUrl(origin);

  return NextResponse.json({
    id: data.id,
    token: data.token,
    link: `${baseUrl}/m/${data.token}`,
  });
}
