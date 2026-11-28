import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getPublicBaseUrl } from "@/lib/env";
import { fetchAllPaged, getSupabaseAdmin } from "@/lib/supabase";
import type { MemberDirectoryRow } from "@/lib/types";

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const rows = await fetchAllPaged<MemberDirectoryRow>((from, to) =>
    supabase.rpc("get_members_directory").range(from, to)
  );

  const origin = new URL(request.url).origin;
  const baseUrl = getPublicBaseUrl(origin);

  return NextResponse.json({
    members: rows.map((r) => ({
      ...r,
      active_recipients: Number(r.active_recipients || 0),
      opted_out_recipients: Number(r.opted_out_recipients || 0),
      link: `${baseUrl}/m/${r.token}`,
    })),
  });
}
