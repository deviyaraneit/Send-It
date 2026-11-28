import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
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

  return NextResponse.json({
    reports: rows.map((r) => {
      const totalActiveRecipients = Number(r.total_active_recipients || 0);
      const totalSent = Number(r.total_sent || 0);
      return {
        ...r,
        total_active_recipients: totalActiveRecipients,
        total_sent: totalSent,
        members_sent_at_least_once: Number(r.members_sent_at_least_once || 0),
        members_completed: Number(r.members_completed || 0),
        active_members_count: Number(r.active_members_count || 0),
        send_events_count: Number(r.send_events_count || 0),
        undo_events_count: Number(r.undo_events_count || 0),
        completion_percent:
          totalActiveRecipients > 0
            ? Math.round((totalSent / totalActiveRecipients) * 100)
            : 0,
      };
    }),
  });
}
