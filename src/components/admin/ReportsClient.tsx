"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { AdminShell } from "./AdminShell";
import { ReportCharts } from "./ReportCharts";
import { buildCsv } from "@/lib/csv";
import {
  aggregateReports,
  computeReportSummary,
  type DailyReportInput,
  type ReportGranularity,
} from "@/lib/report-buckets";

export function ReportsClient({
  appName,
  initialReports,
}: {
  appName: string;
  initialReports: DailyReportInput[];
}) {
  const [reports] = useState<DailyReportInput[]>(initialReports);
  const [granularity, setGranularity] = useState<ReportGranularity>("daily");
  const [loading] = useState(false);

  const summary = useMemo(() => computeReportSummary(reports), [reports]);
  const bucketsAsc = useMemo(
    () => aggregateReports(reports, granularity),
    [reports, granularity]
  );
  const bucketsDesc = useMemo(() => [...bucketsAsc].reverse(), [bucketsAsc]);

  function handleExportAggregatedCsv() {
    const csv = buildCsv(
      [
        "period",
        "campaigns",
        "messages_sent",
        "target_recipients",
        "completion_percent",
        "avg_members_sent",
        "member_completions",
        "send_events",
        "undo_events",
      ],
      bucketsDesc.map((b) => [
        b.fullLabel,
        b.campaignsCount,
        b.totalSent,
        b.totalTarget,
        `${b.completionPercent}%`,
        b.avgMembersSent,
        b.totalMembersCompleted,
        b.sendEventsCount,
        b.undoEventsCount,
      ])
    );

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${granularity}-reports.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AdminShell
      appName={appName}
      title="Reports & Trends"
      subtitle="Daily, weekly, and monthly outreach charts, member completions, and CSV exports."
      actions={
        granularity === "daily" ? (
          <a
            href="/api/admin/reports/export"
            download="daily-reports.csv"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0B3D36] px-5 py-2 text-sm font-semibold text-white hover:opacity-90"
          >
            <Download className="h-4 w-4" />
            Export Daily CSV
          </a>
        ) : (
          <button
            type="button"
            onClick={handleExportAggregatedCsv}
            disabled={bucketsDesc.length === 0}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0B3D36] px-5 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Export {granularity === "weekly" ? "Weekly" : "Monthly"} CSV
          </button>
        )
      }
    >
      <div className="space-y-6">
        {/* Summary KPI strip */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#D3DED9] bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#55706A]">
              Total Campaigns
            </p>
            <p className="mt-2 text-3xl font-bold text-[#0E2A26]">
              {summary.totalCampaigns}
            </p>
          </div>

          <div className="rounded-2xl border border-[#D3DED9] bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#55706A]">
              Cumulative Messages Sent
            </p>
            <p className="mt-2 text-3xl font-bold text-[#0E2A26]">
              {summary.totalMessagesSent.toLocaleString("en-IN")}
            </p>
          </div>

          <div className="rounded-2xl border border-[#D3DED9] bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#55706A]">
              Overall Completion
            </p>
            <p className="mt-2 text-3xl font-bold text-[#138A4E]">
              {summary.avgCompletionPercent}%
            </p>
          </div>

          <div className="rounded-2xl border border-[#D3DED9] bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#55706A]">
              Peak Day
            </p>
            <p className="mt-2 text-2xl font-bold text-[#0E2A26]">
              {summary.peakDaySent.toLocaleString("en-IN")}
            </p>
            {summary.peakDayDate && (
              <p className="mt-0.5 text-xs text-[#55706A]">
                on {summary.peakDayDate}
              </p>
            )}
          </div>
        </section>

        {/* Granularity toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Report granularity"
            className="grid w-full grid-cols-3 rounded-full border border-[#D3DED9] bg-white p-1 sm:inline-flex sm:w-auto"
          >
            {(["daily", "weekly", "monthly"] as const).map((g) => (
              <button
                key={g}
                type="button"
                role="tab"
                aria-selected={granularity === g}
                onClick={() => setGranularity(g)}
                className={`min-h-[40px] rounded-full px-4 sm:px-5 py-1.5 text-sm font-semibold capitalize transition-colors ${
                  granularity === g
                    ? "bg-[#0B3D36] text-white"
                    : "text-[#55706A] hover:text-[#0E2A26]"
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {/* Visual charts */}
        {!loading && bucketsAsc.length > 0 && (
          <ReportCharts buckets={bucketsAsc} />
        )}

        {/* Table / Mobile cards */}
        <section className="rounded-3xl border border-[#D3DED9] bg-white overflow-hidden">
          <div className="divide-y divide-[#D3DED9] md:hidden">
            {loading ? (
              <p className="px-5 py-8 text-center text-sm text-[#55706A]">
                Loading reports...
              </p>
            ) : bucketsDesc.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-[#55706A]">
                No campaigns found yet.
              </p>
            ) : (
              bucketsDesc.map((b) => (
                <div key={b.key} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#0E2A26]">{b.fullLabel}</p>
                      {granularity !== "daily" && (
                        <p className="text-xs text-[#55706A]">
                          {b.campaignsCount}{" "}
                          {b.campaignsCount === 1 ? "campaign" : "campaigns"}
                        </p>
                      )}
                    </div>
                    <span className="inline-flex rounded-full bg-[#DDF2E6] px-3 py-1 text-xs font-bold text-[#0B5F36]">
                      {b.completionPercent}%
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-[#55706A]">
                    <span>
                      Messages:{" "}
                      <strong className="text-[#0E2A26]">
                        {b.totalSent.toLocaleString("en-IN")} /{" "}
                        {b.totalTarget.toLocaleString("en-IN")}
                      </strong>
                    </span>
                    <span>
                      Members:{" "}
                      <strong className="text-[#0E2A26]">
                        {b.avgMembersSent} / {b.activeMembersCount}
                      </strong>
                    </span>
                    <span>
                      Completed:{" "}
                      <strong className="text-[#0E2A26]">
                        {b.totalMembersCompleted}
                      </strong>
                    </span>
                    <span>
                      Events:{" "}
                      <strong className="text-[#0E2A26]">
                        {b.sendEventsCount} / {b.undoEventsCount} undo
                      </strong>
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAF9] text-xs font-bold uppercase tracking-wider text-[#55706A]">
                <tr>
                  <th className="px-5 py-3">
                    {granularity === "daily"
                      ? "Date (IST)"
                      : granularity === "weekly"
                        ? "Week (IST)"
                        : "Month (IST)"}
                  </th>
                  <th className="px-5 py-3">
                    {granularity === "daily"
                      ? "Members Sent ≥ 1"
                      : "Avg Members Sent / Day"}
                  </th>
                  <th className="px-5 py-3">Messages Sent</th>
                  <th className="px-5 py-3">Completion</th>
                  <th className="px-5 py-3">Member Completions</th>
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
                ) : bucketsDesc.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-8 text-center text-[#55706A]"
                    >
                      No campaigns found yet.
                    </td>
                  </tr>
                ) : (
                  bucketsDesc.map((b) => (
                    <tr key={b.key} className="hover:bg-[#F8FAF9]">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#0E2A26]">{b.fullLabel}</p>
                        {granularity !== "daily" && (
                          <p className="text-xs text-[#55706A]">
                            {b.campaignsCount}{" "}
                            {b.campaignsCount === 1 ? "campaign" : "campaigns"}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-medium">
                        {b.avgMembersSent} / {b.activeMembersCount}
                      </td>
                      <td className="px-5 py-3.5 font-medium">
                        {b.totalSent.toLocaleString("en-IN")} /{" "}
                        {b.totalTarget.toLocaleString("en-IN")}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex rounded-full bg-[#DDF2E6] px-3 py-1 text-xs font-bold text-[#0B5F36]">
                          {b.completionPercent}%
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[#0E2A26]">
                        {b.totalMembersCompleted}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#55706A]">
                        {b.sendEventsCount} sent • {b.undoEventsCount} undone
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AdminShell>
  );
}
