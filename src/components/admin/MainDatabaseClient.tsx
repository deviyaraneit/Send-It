"use client";

import { useState, type ChangeEvent } from "react";
import type { MainMember, MainVoter, SyncPlan } from "@/lib/main-database";
import { downloadCsv, gunzipJson, gzip } from "@/lib/browser-files";
import { AdminShell } from "./AdminShell";

type Preview = Omit<SyncPlan, "changed" | "added" | "memberUpdates"> & { answersRemoved: number };
interface Rows {
  members: MainMember[];
  voters: MainVoter[];
}

const n = (v: number) => v.toLocaleString("en-IN");
const card = "rounded-2xl border border-[#D3DED9] bg-white p-4";
const pill = "min-h-[44px] rounded-full border border-[#D3DED9] bg-white px-5 text-sm font-semibold";

async function post(body: object) {
  const res = await fetch("/api/admin/main-database", {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: await gzip(JSON.stringify(body)),
  });
  const isPacked = res.headers.get("content-type") === "application/gzip";
  const json = (await (isPacked ? gunzipJson(res) : res.json()).catch(() => null)) as (Preview & { error?: string; backup?: string }) | null;
  if (!res.ok || !json) {
    throw new Error(json?.error ?? "The server did not answer. Choose the file again to see where things stand.");
  }
  return json;
}

function List({ title, note, items, open }: { title: string; note?: string; items: string[]; open?: boolean }) {
  if (items.length === 0) return null;
  return (
    <details open={open} className={`${card} text-sm`}>
      <summary className="cursor-pointer font-semibold">{title} ({items.length})</summary>
      {note && <p className="mt-1 text-[#55706A]">{note}</p>}
      <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto">
        {items.map((item, i) => <li key={i}>{item}</li>)}
      </ul>
    </details>
  );
}

export function MainDatabaseClient({ appName }: { appName: string }) {
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<Rows | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [sheetNumbers, setSheetNumbers] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setDone("");
    setPreview(null);
    setRows(null);
    setFileName(file.name);
    setBusy("Reading the file…");
    try {
      const { readMainDatabase } = await import("@/lib/main-database-file");
      const next = readMainDatabase(await file.arrayBuffer());
      setBusy("Comparing with the app… (nothing is changed)");
      setPreview(await post(next));
      setRows(next);
      setSheetNumbers(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read the file.");
    } finally {
      setBusy("");
    }
  }

  async function apply() {
    if (!rows || !preview) return;
    const ok = window.confirm(
      `Make the app match this file now?\n\n${n(preview.removed.length)} voters are removed, ${n(preview.summary.moved)} move to another member, and ${preview.switchOff.length} members are switched off. A full backup is saved first.`
    );
    if (!ok) return;
    setError("");
    setBusy("Updating… this can take a few minutes. Keep this page open.");
    try {
      const res = await post({
        ...rows, apply: true, useSheetMemberNumbers: sheetNumbers, seen: JSON.stringify(preview.summary),
      });
      setDone(`Done. The app now has ${n(preview.summary.votersAfter)} voters and ${n(preview.summary.membersAfter)} members. Backup: ${res.backup}.`);
      setPreview(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setPreview(null);
    } finally {
      setRows(null);
      setBusy("");
    }
  }

  const s = preview?.summary;
  return (
    <AdminShell appName={appName} title="Main database" subtitle="Makes the app match the Poriem main database. Preview first.">
      <label className="flex cursor-pointer flex-col gap-1 rounded-2xl border border-dashed border-[#D3DED9] bg-white p-4 focus-within:ring-2 focus-within:ring-[#138A4E]">
        <span className="text-sm font-semibold text-[#0E2A26]">Main database file</span>
        <span className="text-xs text-[#55706A]">{fileName || "Choose Poriem Main Database.xlsx"}</span>
        <input type="file" accept=".xlsx" disabled={Boolean(busy)} onChange={(e) => void pick(e)} className="sr-only" />
      </label>

      {busy && <p role="status" className="mt-4 text-sm font-semibold text-[#55706A]">{busy}</p>}
      {error && <div role="alert" className="mt-4 rounded-2xl bg-[#FDF3E3] px-4 py-3 text-sm font-medium text-[#8A5200]">{error}</div>}
      {done && <div role="status" className="mt-4 rounded-2xl bg-[#DDF2E6] px-4 py-3 text-sm font-medium text-[#0B5F36]">{done}</div>}

      {preview && s && (
        <div className="mt-6 space-y-4">
          <div className={`${card} overflow-x-auto`}>
            <table className="w-full text-left text-sm">
              <thead className="text-[#55706A]">
                <tr><th className="py-1 font-medium"></th><th className="py-1 text-right font-medium">Now</th><th className="py-1 text-right font-medium">After</th></tr>
              </thead>
              <tbody className="tabular-nums">
                {([
                  ["Voters", s.votersNow, s.votersAfter],
                  ["Voters who can be messaged", s.withNumberNow, s.withNumberAfter],
                  ["Members", s.membersNow, s.membersAfter],
                ] as const).map(([label, a, b]) => (
                  <tr key={label} className="border-t border-[#E6EDEA]">
                    <td className="py-2">{label}</td><td className="py-2 text-right">{n(a)}</td><td className="py-2 text-right font-bold">{n(b)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={`${card} space-y-3 text-sm`}>
            <p><strong>{n(preview.removed.length)} voters removed:</strong> {n(s.removed["Other constituency"])} from other constituencies, {n(s.removed["Not on the Nov 2026 roll"])} not on the Nov 2026 roll, {n(s.removed["No voter ID"])} without a voter ID. Their message history leaves the app and stays in the backup.</p>
            {preview.answersRemoved > 0 && (
              <p><strong>{n(preview.answersRemoved)} voter form answers</strong> belong to removed voters. <a className="font-semibold underline" href="/api/admin/voter-checks/export">Download all answers</a> first if you need them.</p>
            )}
            <p><strong>{n(s.moved)} voters move</strong> to another member; {n(s.sameMember)} stay. Their history and answers move with them.{s.added > 0 && ` ${n(s.added)} new voters are added.`}</p>
            <p><strong>One message per phone:</strong> {n(s.sharedNumber)} voters share a number already used by someone else, so they are listed by name only. {n(s.noNumber)} have no number. {n(s.numbersFilled)} missing numbers are filled in.</p>
            <p><strong>Voters a member can message:</strong> smallest {s.smallest}, middle {s.middle}, largest {s.largest}.</p>
            <p className="text-[#55706A]">The app&apos;s number is kept for {n(s.voterNumberDiffs)} voters whose number differs in the file. {n(s.namesCorrected)} voter names are corrected to match the voter ID.</p>
          </div>

          <List
            open
            title="Members to be switched off"
            note="They are not in the new list. They can no longer sign in, but are not deleted. If someone should stay, add them to the Excel file first."
            items={[...preview.switchOff].sort((a, b) => b.taps - a.taps || a.booth - b.booth).map((m) => `Booth ${m.booth}: ${m.name}${m.taps ? ` (messages sent: ${n(m.taps)})` : ""}${m.secondCopy ? " (second copy, the other one stays)" : ""}`)}
          />
          <List title="New members" items={preview.newMembers.map((m) => `Booth ${m.booth}: ${m.name}${m.phone ? "" : " (no number, cannot sign in yet)"}`)} />
          <List title="Members moving to another booth" items={preview.movedMembers.map((m) => `${m.name}: Booth ${m.from} to Booth ${m.to}`)} />
          <List
            title="Names that differ: please check it is the same person"
            note="The app's name is kept, because members sign in with it."
            items={preview.nearMatches.map((m) => `Booth ${m.booth}: ${m.appName} (new list: ${m.sheetName})`)}
          />
          {preview.memberNumberDiffs.length > 0 && (
            <div className={`${card} text-sm`}>
              <h2 className="font-semibold">Members with a different number in the new list ({preview.memberNumberDiffs.length})</h2>
              <ul className="mt-2 space-y-1">
                {preview.memberNumberDiffs.map((m) => <li key={m.id}>Booth {m.booth}: {m.name}, app {m.appPhone}, new list {m.sheetPhone}</li>)}
              </ul>
              <label className="mt-3 flex min-h-[44px] items-center gap-3 font-medium">
                <input type="checkbox" className="h-5 w-5" checked={sheetNumbers} disabled={Boolean(busy)} onChange={(e) => setSheetNumbers(e.target.checked)} />
                Use the new list&apos;s numbers (these members then sign in with them)
              </label>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" className={pill} onClick={() => downloadCsv("voters-removed.csv", ["Booth", "Member", "Voter", "Voter ID", "Number", "Reason"], preview.removed.map((v) => [v.booth, v.member, v.name, v.epic, v.phone, v.reason]))}>
              Download removed voters
            </button>
            <button type="button" className={pill} onClick={() => downloadCsv("voters-moved.csv", ["Voter", "Voter ID", "From booth", "From member", "To booth", "To member"], preview.moved.map((v) => [v.name, v.epic, v.fromBooth, v.from, v.toBooth, v.to]))}>
              Download moved voters
            </button>
            <button type="button" className={pill} onClick={() => downloadCsv("new-lists.csv", ["Booth", "Member", "Voters", "Can be messaged", "New member"], preview.lists.map((l) => [l.booth, l.name, l.total, l.withNumber, l.isNew ? "yes" : ""]))}>
              Download each member&apos;s new total
            </button>
          </div>

          <div className={`${card} space-y-3 text-sm`}>
            <p>Nothing has changed yet. Pressing this saves a full backup, then updates everything together. If any check fails, nothing is changed.</p>
            <button type="button" onClick={() => void apply()} disabled={Boolean(busy)} className="min-h-[48px] rounded-full bg-[#138A4E] px-8 text-base font-semibold text-white disabled:opacity-60">
              Make the app match this file
            </button>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
