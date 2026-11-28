"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Download, Upload } from "lucide-react";
import { AdminShell } from "./AdminShell";
import { buildCsv } from "@/lib/csv";

interface ProblemRow {
  rowNumber: number;
  severity: "error" | "warning";
  category: string;
  issue: string;
  votingBooth: string;
  memberName: string;
  memberPhone: string;
  endUserName: string;
  endUserNumber: string;
}

interface MemberCountWarning {
  votingBooth: string;
  memberName: string;
  memberPhone: string;
  recipientCount: number;
}

interface PreviewResponse {
  fileName: string;
  missingHeaders: string[];
  summary: {
    totalDataRows: number;
    validRows: number;
    boothsCount: number;
    membersCount: number;
    recipientsCount: number;
    invalidRowsCount: number;
    duplicateRowsCount: number;
    sharedNumberWarningsCount: number;
    membersNotFiftyCount: number;
  };
  invalidRows: ProblemRow[];
  duplicateRows: ProblemRow[];
  sharedNumberWarnings: ProblemRow[];
  memberCountWarnings: MemberCountWarning[];
  problemRowsForDownload: ProblemRow[];
}

export function ImportClient({ appName }: { appName: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [activeTab, setActiveTab] = useState<
    "invalid" | "duplicates" | "shared" | "counts"
  >("invalid");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState("");
  const [commitSuccess, setCommitSuccess] = useState<string>("");

  async function handlePreview(selectedFile: File) {
    setFile(selectedFile);
    setError("");
    setCommitSuccess("");
    setPreview(null);
    setLoadingPreview(true);

    try {
      const fd = new FormData();
      fd.set("file", selectedFile);

      const res = await fetch("/api/admin/import/preview", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as PreviewResponse & { error?: string };

      if (!res.ok) {
        setError(json.error || "Could not preview file.");
        return;
      }

      setPreview(json);
      if (json.invalidRows.length > 0) setActiveTab("invalid");
      else if (json.duplicateRows.length > 0) setActiveTab("duplicates");
      else if (json.sharedNumberWarnings.length > 0) setActiveTab("shared");
      else if (json.memberCountWarnings.length > 0) setActiveTab("counts");
    } catch {
      setError("Network error while reading file.");
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleCommit() {
    if (!file || !preview || preview.summary.validRows === 0) return;
    setCommitting(true);
    setError("");
    setCommitSuccess("");

    try {
      const fd = new FormData();
      fd.set("file", file);

      const res = await fetch("/api/admin/import/commit", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        error?: string;
        result?: {
          boothsUpserted: number;
          membersCreated: number;
          membersUpdated: number;
          recipientsUpserted: number;
        };
      };

      if (!res.ok) {
        setError(json.error || "Import failed.");
        return;
      }

      const r = json.result!;
      setCommitSuccess(
        `Import complete: ${r.boothsUpserted} booths, ${r.membersCreated} new members created, ${r.membersUpdated} existing members updated (all tokens kept), ${r.recipientsUpserted} recipients upserted.`
      );
    } catch {
      setError("Network error while saving import.");
    } finally {
      setCommitting(false);
    }
  }

  function downloadProblemRows() {
    if (!preview || preview.problemRowsForDownload.length === 0) return;
    const csv = buildCsv(
      [
        "row_number",
        "severity",
        "category",
        "issue",
        "voting_booth",
        "member_name",
        "member_phone",
        "end_user_name",
        "end_user_number",
      ],
      preview.problemRowsForDownload.map((r) => [
        r.rowNumber || "",
        r.severity,
        r.category,
        r.issue,
        r.votingBooth,
        r.memberName,
        r.memberPhone,
        r.endUserName,
        r.endUserNumber,
      ])
    );

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "import-problem-rows.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AdminShell
      appName={appName}
      title="Excel Import"
      subtitle="Required columns: voting_booth, member_name, member_phone, end_user_name, end_user_number (optional: member_email for Google login). Re-imports preserve existing tokens and progress."
    >
      <div className="space-y-6">
        <section className="rounded-3xl border border-[#D3DED9] bg-white p-6">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#D3DED9] bg-[#F8FAF9] px-6 py-10 text-center transition-colors hover:border-[#0B3D36]">
            <Upload className="h-8 w-8 text-[#0B3D36] mb-3" />
            <span className="text-base font-bold text-[#0E2A26]">
              {file ? file.name : "Choose an Excel (.xlsx / .xls) or CSV file"}
            </span>
            <span className="mt-1 text-sm text-[#55706A]">
              Preview runs automatically before anything is written to the database
            </span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const chosen = e.target.files?.[0];
                if (chosen) void handlePreview(chosen);
              }}
            />
          </label>
        </section>

        {loadingPreview && (
          <div className="rounded-2xl border border-[#D3DED9] bg-white p-6 text-center text-[#55706A]">
            Parsing and validating spreadsheet...
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-[#E9A23B] bg-[#FDF3E3] p-4 text-sm font-medium text-[#8A5200]">
            {error}
          </div>
        )}

        {commitSuccess && (
          <div className="flex items-start gap-3 rounded-2xl border border-[#B9DFCA] bg-[#DDF2E6] p-4 text-sm font-semibold text-[#0B5F36]">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
            <span>{commitSuccess}</span>
          </div>
        )}

        {preview && preview.missingHeaders.length > 0 && (
          <div className="rounded-2xl border border-[#E9A23B] bg-[#FDF3E3] p-5 text-sm text-[#8A5200]">
            <strong>Missing required columns:</strong>{" "}
            {preview.missingHeaders.join(", ")}
          </div>
        )}

        {preview && preview.missingHeaders.length === 0 && (
          <>
            {/* Summary cards */}
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-2xl border border-[#D3DED9] bg-white p-4">
                <p className="text-xs font-semibold text-[#55706A]">Booths</p>
                <p className="mt-1 text-2xl font-bold text-[#0E2A26]">
                  {preview.summary.boothsCount}
                </p>
              </div>
              <div className="rounded-2xl border border-[#D3DED9] bg-white p-4">
                <p className="text-xs font-semibold text-[#55706A]">Members</p>
                <p className="mt-1 text-2xl font-bold text-[#0E2A26]">
                  {preview.summary.membersCount}
                </p>
              </div>
              <div className="rounded-2xl border border-[#D3DED9] bg-white p-4">
                <p className="text-xs font-semibold text-[#55706A]">
                  Valid Recipients
                </p>
                <p className="mt-1 text-2xl font-bold text-[#138A4E]">
                  {preview.summary.recipientsCount}
                </p>
              </div>
              <div className="rounded-2xl border border-[#D3DED9] bg-white p-4">
                <p className="text-xs font-semibold text-[#55706A]">
                  Invalid Rows
                </p>
                <p className="mt-1 text-2xl font-bold text-[#8A5200]">
                  {preview.summary.invalidRowsCount}
                </p>
              </div>
              <div className="rounded-2xl border border-[#D3DED9] bg-white p-4">
                <p className="text-xs font-semibold text-[#55706A]">
                  Duplicate Rows
                </p>
                <p className="mt-1 text-2xl font-bold text-[#8A5200]">
                  {preview.summary.duplicateRowsCount}
                </p>
              </div>
              <div className="rounded-2xl border border-[#D3DED9] bg-white p-4">
                <p className="text-xs font-semibold text-[#55706A]">
                  Members ≠ 50
                </p>
                <p className="mt-1 text-2xl font-bold text-[#8A5200]">
                  {preview.summary.membersNotFiftyCount}
                </p>
              </div>
            </section>

            {/* Action bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D3DED9] bg-white p-4">
              <div className="text-sm text-[#55706A]">
                Ready to upsert{" "}
                <strong className="text-[#0E2A26]">
                  {preview.summary.validRows}
                </strong>{" "}
                valid rows across{" "}
                <strong className="text-[#0E2A26]">
                  {preview.summary.membersCount}
                </strong>{" "}
                members.
                {preview.summary.sharedNumberWarningsCount > 0 && (
                  <span className="ml-2 inline-flex items-center gap-1 text-[#8A5200]">
                    <AlertTriangle className="h-4 w-4" />
                    {preview.summary.sharedNumberWarningsCount} shared number
                    warnings (allowed)
                  </span>
                )}
              </div>

              <div className="flex w-full sm:w-auto flex-wrap gap-2">
                {preview.problemRowsForDownload.length > 0 && (
                  <button
                    type="button"
                    onClick={downloadProblemRows}
                    className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-[#D3DED9] bg-white px-5 py-2 text-sm font-semibold text-[#0E2A26] hover:bg-[#F1F5F3]"
                  >
                    <Download className="h-4 w-4" />
                    Download problem rows ({preview.problemRowsForDownload.length})
                  </button>
                )}

                <button
                  type="button"
                  disabled={committing || preview.summary.validRows === 0}
                  onClick={() => void handleCommit()}
                  className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#138A4E] px-6 py-2 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {committing ? "Importing..." : "Confirm & Import"}
                </button>
              </div>
            </div>

            {/* Problem rows viewer */}
            {preview.problemRowsForDownload.length > 0 && (
              <section className="rounded-3xl border border-[#D3DED9] bg-white overflow-hidden">
                <div className="flex flex-wrap gap-2 border-b border-[#D3DED9] px-5 py-3 bg-[#F8FAF9]">
                  <button
                    type="button"
                    onClick={() => setActiveTab("invalid")}
                    className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                      activeTab === "invalid"
                        ? "bg-[#0B3D36] text-white"
                        : "text-[#55706A]"
                    }`}
                  >
                    Invalid ({preview.invalidRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("duplicates")}
                    className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                      activeTab === "duplicates"
                        ? "bg-[#0B3D36] text-white"
                        : "text-[#55706A]"
                    }`}
                  >
                    Duplicates ({preview.duplicateRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("shared")}
                    className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                      activeTab === "shared"
                        ? "bg-[#0B3D36] text-white"
                        : "text-[#55706A]"
                    }`}
                  >
                    Shared Numbers ({preview.sharedNumberWarnings.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("counts")}
                    className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                      activeTab === "counts"
                        ? "bg-[#0B3D36] text-white"
                        : "text-[#55706A]"
                    }`}
                  >
                    Members ≠ 50 ({preview.memberCountWarnings.length})
                  </button>
                </div>

                <div className="overflow-x-auto max-h-[420px]">
                  {activeTab === "counts" ? (
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#F8FAF9] text-xs font-bold uppercase text-[#55706A]">
                        <tr>
                          <th className="px-4 py-2.5">Booth</th>
                          <th className="px-4 py-2.5">Member</th>
                          <th className="px-4 py-2.5">Member Phone</th>
                          <th className="px-4 py-2.5">Recipients in Sheet</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D3DED9]">
                        {preview.memberCountWarnings.slice(0, 200).map((w, i) => (
                          <tr key={i}>
                            <td className="px-4 py-2.5">{w.votingBooth}</td>
                            <td className="px-4 py-2.5 font-medium">
                              {w.memberName}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-xs">
                              {w.memberPhone}
                            </td>
                            <td className="px-4 py-2.5 font-bold text-[#8A5200]">
                              {w.recipientCount}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#F8FAF9] text-xs font-bold uppercase text-[#55706A]">
                        <tr>
                          <th className="px-4 py-2.5">Row</th>
                          <th className="px-4 py-2.5">Booth</th>
                          <th className="px-4 py-2.5">Member</th>
                          <th className="px-4 py-2.5">End User</th>
                          <th className="px-4 py-2.5">Number</th>
                          <th className="px-4 py-2.5">Issue</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D3DED9]">
                        {(activeTab === "invalid"
                          ? preview.invalidRows
                          : activeTab === "duplicates"
                            ? preview.duplicateRows
                            : preview.sharedNumberWarnings
                        )
                          .slice(0, 200)
                          .map((r, i) => (
                            <tr key={i}>
                              <td className="px-4 py-2.5 font-mono text-xs">
                                {r.rowNumber}
                              </td>
                              <td className="px-4 py-2.5">{r.votingBooth}</td>
                              <td className="px-4 py-2.5">
                                {r.memberName}{" "}
                                <span className="font-mono text-xs text-[#55706A]">
                                  ({r.memberPhone})
                                </span>
                              </td>
                              <td className="px-4 py-2.5">{r.endUserName}</td>
                              <td className="px-4 py-2.5 font-mono text-xs">
                                {r.endUserNumber}
                              </td>
                              <td className="px-4 py-2.5 text-xs text-[#8A5200]">
                                {r.issue}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </AdminShell>
  );
}
