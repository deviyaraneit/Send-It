import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { buildCsv } from "@/lib/csv";
import { fetchAllPaged, getSupabaseAdmin } from "@/lib/supabase";

interface JoinRow {
  name: string;
  booth_number: number;
  whatsapp: string;
  address: string;
  photo_path: string | null;
  created_at: string;
}

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const rows = await fetchAllPaged<JoinRow>((from, to) =>
    supabase
      .from("join_submissions")
      .select("name, booth_number, whatsapp, address, photo_path, created_at")
      .order("booth_number", { ascending: true })
      .order("name", { ascending: true })
      .range(from, to)
  );

  const csv = buildCsv(
    ["booth", "name", "whatsapp", "address", "photo", "submitted_at"],
    rows.map((r) => [
      r.booth_number,
      r.name,
      r.whatsapp,
      r.address,
      r.photo_path ? "yes" : "no",
      r.created_at,
    ])
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="join-form-submissions.csv"',
      "Cache-Control": "no-store",
    },
  });
}
