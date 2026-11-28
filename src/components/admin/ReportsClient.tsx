"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { AdminShell } from "./AdminShell";

interface DailyReportItem {
  campaign_id: string;
  date: string;
  caption: string;
  total_active_recipients: number;
  total_sent: number;
  completion_percent: number;
  members_sent_at_least_once: number;
  members_completed: number;
  active_members_count: number;
  send_events_count: number;
  undo_events_count: number;
}

export function ReportsClient({ appName }: { appName: string }) {
  const [reports, setReports] = useState<DailyReportItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/admin/reports");
        if (res.ok) {
          const json = (await res.json()) as { reports: DailyReportItem[] };
          setReports(json.reports);
        }
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  return (
    <AdminShell
      appName={appName}
      title="Daily Reports"
      subtitle="Day-by-day outreach activity, member completions, and tap/undo audit totals."
      actions={
        <a
          href="/api/admin/reports/export"
          download="daily-reports.csv"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0B3D36] px-5 py-2 text-sm font-semibold text-white hover:opacity-90"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </a>
      }
    >
      <section className="rounded-3xl border border-[#D3DED9] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F8FAF9] text-xs font-bold uppercase tracking-wider text-[#55706A]">
              <tr>
                <th className="px-5 py-3">Date (IST)</th>
                <th className="px-5 py-3">Members Sent ≥ 1</th>
                <th className="px-5 py-3">Messages Sent</th>
                <th className="px-5 py-3">Completion</th>
                <th className="px-5 py-3">Members Completed</th>
                <th className="px-5 py-3">Send / Undo Events</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D3DED9]">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-[#55706A]"
                  >
                    Loading reports...
                  </td>
                </tr>
              ) : reports.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-[#55706A]"
                  >
                    No campaigns found yet.
                  </td>
                </tr>
              ) : (
                reports.map((r) => (
                  <tr key={r.campaign_id} className="hover:bg-[#F8FAF9]">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-[#0E2A26]">{r.date}</p>
                      <p className="text-xs text-[#55706A] line-clamp-1 max-w-xs">
                        {r.caption}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 font-medium">
                      {r.members_sent_at_least_once} / {r.active_members_count}
                    </td>
                    <td className="px-5 py-3.5 font-medium">
                      {r.total_sent.toLocaleString("en-IN")} /{" "}
                      {r.total_active_recipients.toLocaleString("en-IN")}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex rounded-full bg-[#DDF2E6] px-3 py-1 text-xs font-bold text-[#0B5F36]">
                        {r.completion_percent}%
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-[#0E2A26]">
                      {r.members_completed}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#55706A]">
                      {r.send_events_count} sent • {r.undo_events_count} undone
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </AdminShell>
  );
}
