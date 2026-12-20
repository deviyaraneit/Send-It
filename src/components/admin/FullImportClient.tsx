"use client";

import { useState, type ChangeEvent } from "react";
import type { ImportPlan, VoterRow, WorkerRow } from "@/lib/strict-import";
import { AdminShell } from "./AdminShell";

type Summary = ImportPlan["summary"];

export function FullImportClient({ appName }: { appName: string }) {
  const [rows, setRows] = useState<{ workers: WorkerRow[]; voters: VoterRow[] } | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function send(data: { workers: WorkerRow[]; voters: VoterRow[] }, apply: boolean) {
    const res = await fetch("/api/admin/strict-import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, apply }),
    });
    const json = (await res.json().catch(() => ({}))) as { summary?: Summary; backup?: string; error?: string };
    if (!res.ok || !json.summary) throw new Error(json.error ?? "The server did not finish. Please try again.");
    return { summary: json.summary, backup: json.backup };
  }

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setDone("");
    setSummary(null);
    setRows(null);
    setBusy("Reading the file…");
    try {
      const { readStrictWorkbook } = await import("@/lib/strict-import-file");
      const data = readStrictWorkbook(await file.arrayBuffer());
      setBusy("Preparing the preview… (nothing is changed)");
      const result = await send(data, false);
      setRows(data);
      setSummary(result.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read the file.");
    } finally {
      setBusy("");
    }
  }

  async function runImport() {
    if (!rows) return;
    if (!window.confirm("Import now? Make sure no member is sending messages at the moment.")) return;
    setError("");
    setBusy("Importing… this can take a few minutes. Keep this page open.");
    try {
      const result = await send(rows, true);
      setSummary(result.summary);
      setDone(`Import finished. A backup was saved (${result.backup}).`);
      setRows(null);
    } catch (err) {
      setError(
        `${err instanceof Error ? err.message : "Import failed."} Choose the file again and import once more; it will continue without creating duplicates.`
      );
      setRows(null);
    } finally {
      setBusy("");
    }
  }

  const counts: Array<[string, number]> = summary
    ? [
        ["Members in file", summary.membersInFile],
        ["Members matched", summary.membersMatched],
        ["Members to add", summary.membersAdded.length],
        ["Members only in app (kept)", summary.membersOnlyInApp.length],
        ["Voters in file", summary.votersInFile],
        ["Voters to add", summary.votersAdded],
        ["Voters moving to another member", summary.votersMoved],
        ["Voters updated", summary.votersUpdated],
        ["With a number", summary.votersWithNumber],
        ["Number needed", summary.votersNumberNeeded],
        ["App voters not in file (kept)", summary.votersOnlyInApp],
      ]
    : [];

  const lists: Array<[string, string[]]> = summary
    ? [
        ["Members to add", summary.membersAdded],
        ["Added with a blank number", summary.membersBlankNumber],
        ["Keeping the number already in the app", summary.membersNumberKept],
        ["Only in the app", summary.membersOnlyInApp],
      ]
    : [];

  return (
    <AdminShell appName={appName} title="Full voter list" subtitle="Preview first. Nothing changes until you press Import.">
      <label className="inline-flex min-h-[44px] cursor-pointer items-center rounded-full bg-[#0B3D36] px-5 text-sm font-semibold text-white">
        Choose Excel file
        <input type="file" accept=".xlsx" onChange={(e) => void handleFile(e)} disabled={Boolean(busy)} className="sr-only" />
      </label>

      {busy && <p role="status" className="mt-4 text-sm font-semibold text-[#55706A]">{busy}</p>}
      {error && <div role="alert" className="mt-4 rounded-2xl bg-[#FDF3E3] px-4 py-3 text-sm font-medium text-[#8A5200]">{error}</div>}
      {done && <div role="status" className="mt-4 rounded-2xl bg-[#DDF2E6] px-4 py-3 text-sm font-medium text-[#0B5F36]">{done}</div>}

      {summary && (
        <div className="mt-6 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {counts.map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-[#D3DED9] bg-white p-4">
                <div className="text-2xl font-bold">{value.toLocaleString("en-IN")}</div>
                <div className="text-sm text-[#55706A]">{label}</div>
              </div>
            ))}
          </div>
          {lists.map(([label, items]) =>
            items.length ? (
              <details key={label} className="rounded-2xl border border-[#D3DED9] bg-white p-4 text-sm">
                <summary className="cursor-pointer font-semibold">{label} ({items.length})</summary>
                <ul className="mt-2 max-h-64 overflow-y-auto text-[#55706A]">
                  {items.map((item, i) => (
                    <li key={`${item}-${i}`}>{item}</li>
                  ))}
                </ul>
              </details>
            ) : null
          )}
          {rows && (
            <button
              type="button"
              onClick={() => void runImport()}
              disabled={Boolean(busy)}
              className="min-h-[48px] rounded-full bg-[#138A4E] px-8 text-base font-semibold text-white disabled:opacity-60"
            >
              Import
            </button>
          )}
        </div>
      )}
    </AdminShell>
  );
}
