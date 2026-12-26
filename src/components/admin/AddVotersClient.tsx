"use client";

import { useState, type ChangeEvent } from "react";
import type { FileMember, FileVoter, OldVoter, VoterAddPlan } from "@/lib/voter-add";
import { AdminShell } from "./AdminShell";

type Summary = VoterAddPlan["summary"];
interface Result {
  summary: Summary;
  phoneDiffs: VoterAddPlan["phoneDiffs"];
  blankAdded: VoterAddPlan["blankAdded"];
  backup?: string;
}
interface Rows {
  members: FileMember[];
  voters: FileVoter[];
  earlier: OldVoter[];
}

async function gzip(text: string): Promise<Blob> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}

function downloadCsv(name: string, header: string[], rows: Array<Array<string | number>>) {
  const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function AddVotersClient({ appName }: { appName: string }) {
  const [newSheet, setNewSheet] = useState<{ members: FileMember[]; voters: FileVoter[]; name: string } | null>(null);
  const [earlier, setEarlier] = useState<{ rows: OldVoter[]; name: string } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [ready, setReady] = useState<Rows | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function send(rows: Rows, apply: boolean) {
    const body = await gzip(JSON.stringify({ ...rows, apply }));
    const res = await fetch("/api/admin/voter-add", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-gzip": "1" },
      body,
    });
    const json = (await res.json().catch(() => ({}))) as Partial<Result> & { error?: string };
    if (!res.ok || !json.summary) throw new Error(json.error ?? "The server did not finish. Please try again.");
    return json as Result;
  }

  async function preview(nextNew: typeof newSheet, nextEarlier: typeof earlier) {
    if (!nextNew || !nextEarlier) return;
    setBusy("Preparing the preview… (nothing is changed)");
    try {
      const rows = { members: nextNew.members, voters: nextNew.voters, earlier: nextEarlier.rows };
      const next = await send(rows, false);
      setReady(rows);
      setResult(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not prepare the preview.");
    } finally {
      setBusy("");
    }
  }

  async function pick(kind: "new" | "earlier", e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setDone("");
    setResult(null);
    setReady(null);
    setBusy("Reading the file…");
    try {
      const lib = await import("@/lib/voter-add-file");
      const data = await file.arrayBuffer();
      if (kind === "new") {
        const parsed = { ...lib.readNewSheet(data), name: file.name };
        setNewSheet(parsed);
        await preview(parsed, earlier);
      } else {
        const parsed = { rows: lib.readEarlierSheet(data), name: file.name };
        setEarlier(parsed);
        await preview(newSheet, parsed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read the file.");
    } finally {
      setBusy("");
    }
  }

  async function runImport() {
    if (!ready) return;
    if (!window.confirm("Add the new people now? Existing voters stay as they are. A backup is saved first.")) return;
    setError("");
    setBusy("Adding… this can take a few minutes. Keep this page open.");
    try {
      const next = await send(ready, true);
      setResult(next);
      setDone(`Done. A backup was saved (${next.backup}).`);
      setReady(null);
    } catch (err) {
      setError(
        `${err instanceof Error ? err.message : "Failed."} Choose the files again and press Add once more: people already added are recognised and not added twice.`
      );
      setReady(null);
    } finally {
      setBusy("");
    }
  }

  const s = result?.summary;
  const counts: Array<[string, number]> = s
    ? [
        ["Voters in the app now", s.appVoters],
        ["Voters in the new sheet", s.sheetVoters],
        ["Already in the app (same voter ID)", s.alreadyInApp],
        ["New people to add", s.newPeople],
        ["…with a number", s.newWithNumber],
        ["…number left blank", s.newWithoutNumber],
        ["…from Poriem", s.newPoriem],
        ["…from other constituencies", s.newOtherConstituency],
        ["Same person, different number (app's kept)", s.changedNumbers],
        ["App voters I could not identify", s.appVotersUnidentified],
        ["Members to add", s.membersToAdd.length],
        ["Members getting new voters", s.membersGettingNewVoters],
      ]
    : [];
  const d = s?.distribution;

  return (
    <AdminShell appName={appName} title="Add new voters" subtitle="Preview first. Nothing changes until you press Add.">
      <div className="grid gap-3 sm:grid-cols-2">
        {(
          [
            ["new", "1. The new sheet", newSheet?.name],
            ["earlier", "2. The earlier Poriem sheet", earlier?.name],
          ] as const
        ).map(([kind, label, picked]) => (
          <label key={kind} className="flex cursor-pointer flex-col gap-1 rounded-2xl border border-dashed border-[#D3DED9] bg-white p-4">
            <span className="text-sm font-semibold text-[#0E2A26]">{label}</span>
            <span className="text-xs text-[#55706A]">{picked ?? "Choose an Excel file"}</span>
            <input type="file" accept=".xlsx" disabled={Boolean(busy)} onChange={(e) => void pick(kind, e)} className="sr-only" />
          </label>
        ))}
      </div>

      {busy && <p role="status" className="mt-4 text-sm font-semibold text-[#55706A]">{busy}</p>}
      {error && <div role="alert" className="mt-4 rounded-2xl bg-[#FDF3E3] px-4 py-3 text-sm font-medium text-[#8A5200]">{error}</div>}
      {done && <div role="status" className="mt-4 rounded-2xl bg-[#DDF2E6] px-4 py-3 text-sm font-medium text-[#0B5F36]">{done}</div>}

      {s && d && result && (
        <div className="mt-6 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {counts.map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-[#D3DED9] bg-white p-4">
                <div className="text-2xl font-bold">{value.toLocaleString("en-IN")}</div>
                <div className="text-sm text-[#55706A]">{label}</div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-[#D3DED9] bg-white p-4 text-sm">
            <h2 className="font-semibold">Voters per member after adding ({d.members} members)</h2>
            <p className="mt-1 text-[#55706A]">
              Smallest {d.min} · middle {d.median} · largest {d.max} · 1 in 10 members has under {d.p10} · 1 in 10 has over {d.p90}
            </p>
            <ul className="mt-2 grid grid-cols-2 gap-x-6 sm:grid-cols-3">
              {d.buckets.map((b) => (
                <li key={b.label}>
                  {b.label}: <strong>{b.count}</strong> members
                </li>
              ))}
            </ul>
          </div>

          {(
            [
              ["Members to add", s.membersToAdd],
              ["Members in the sheet without a number (not added)", s.membersSkippedNoNumber],
              ["Matched by name (the app's number is kept)", s.membersMatchedByName],
            ] as const
          ).map(([label, items]) =>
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

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="min-h-[44px] rounded-full border border-[#D3DED9] bg-white px-5 text-sm font-semibold"
              onClick={() =>
                downloadCsv("numbers-different-in-sheet.csv", ["Booth", "Name", "Number in app (kept)", "Number in sheet"],
                  result.phoneDiffs.map((r) => [r.booth, r.name, r.appPhone, r.sheetPhone]))
              }
            >
              Download different numbers ({result.phoneDiffs.length})
            </button>
            <button
              type="button"
              className="min-h-[44px] rounded-full border border-[#D3DED9] bg-white px-5 text-sm font-semibold"
              onClick={() =>
                downloadCsv("added-without-number.csv", ["Booth", "Name", "Number in sheet (already used)", "Constituency"],
                  result.blankAdded.map((r) => [r.booth, r.name, r.sheetPhone, r.constituency]))
              }
            >
              Download people added without a number ({result.blankAdded.length})
            </button>
          </div>

          {ready && (
            <button
              type="button"
              onClick={() => void runImport()}
              disabled={Boolean(busy)}
              className="min-h-[48px] rounded-full bg-[#138A4E] px-8 text-base font-semibold text-white disabled:opacity-60"
            >
              Add new people
            </button>
          )}
        </div>
      )}
    </AdminShell>
  );
}
