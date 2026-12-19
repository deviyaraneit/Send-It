import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { JOIN_BUCKET } from "@/lib/join";
import { fetchAllPaged, getSupabaseAdmin } from "@/lib/supabase";

interface JoinRow {
  id: string;
  name: string;
  booth_number: number;
  whatsapp: string;
  address: string;
  photo_path: string | null;
  submit_count: number;
  created_at: string;
  updated_at: string;
}

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const rows = await fetchAllPaged<JoinRow>((from, to) =>
      supabase
        .from("join_submissions")
        .select("*")
        .order("booth_number", { ascending: true })
        .order("name", { ascending: true })
        .range(from, to)
    );

    // Photos are private: hand the admin short-lived signed links (1 hour).
    const paths = rows.map((r) => r.photo_path).filter((p): p is string => Boolean(p));
    const urlByPath = new Map<string, string>();
    for (let i = 0; i < paths.length; i += 200) {
      const { data } = await supabase.storage
        .from(JOIN_BUCKET)
        .createSignedUrls(paths.slice(i, i + 200), 3600);
      for (const item of data ?? []) {
        if (item.path && item.signedUrl) urlByPath.set(item.path, item.signedUrl);
      }
    }

    return NextResponse.json({
      submissions: rows.map((r) => ({
        id: r.id,
        name: r.name,
        boothNumber: r.booth_number,
        whatsapp: r.whatsapp,
        address: r.address,
        photoUrl: r.photo_path ? (urlByPath.get(r.photo_path) ?? null) : null,
        submitCount: r.submit_count,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load submissions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
