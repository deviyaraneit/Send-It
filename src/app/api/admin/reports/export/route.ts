import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { buildCsv } from "@/lib/csv";
import { fetchAllPaged, getSupabaseAdmin } from "@/lib/supabase";
import type { DailyReportRow } from "@/lib/types";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const rows = await fetchAllPaged<DailyReportRow>((from, to) =>
    supabase.rpc("get_daily_reports").range(from, to)
  );

  const csv = buildCsv(
    [
      "date",
      "caption",
      "members_sent_at_least_once",
      "messages_sent",
      "total_active_recipients",
      "completion_percent",
      "members_completed",
      "active_members",
      "send_events",
      "undo_events",
    ],
    rows.map((r) => {
      const totalActive = Number(r.total_active_recipients || 0);
      const totalSent = Number(r.total_sent || 0);
      const pct = totalActive > 0 ? Math.round((totalSent / totalActive) * 100) : 0;
      return [
        r.date,
        r.caption,
        Number(r.members_sent_at_least_once || 0),
        totalSent,
        totalActive,
        `${pct}%`,
        Number(r.members_completed || 0),
        Number(r.active_members_count || 0),
        Number(r.send_events_count || 0),
        Number(r.undo_events_count || 0),
      ];
    })
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="daily-reports.csv"',
      "Cache-Control": "no-store",
    },
  });
}
