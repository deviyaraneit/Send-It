import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { buildCsv } from "@/lib/csv";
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

  const csv = buildCsv(
    ["booth", "member", "phone", "email", "link", "active", "active_recipients"],
    rows.map((r) => [
      r.booth_name,
      r.member_name,
      r.member_phone ?? "",
      r.member_email ?? "",
      `${baseUrl}/m/${r.token}`,
      r.active ? "yes" : "no",
      Number(r.active_recipients || 0),
    ])
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="member-links.csv"',
      "Cache-Control": "no-store",
    },
  });
}
