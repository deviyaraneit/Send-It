"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, Check, Search } from "lucide-react";
import type { FormVoter } from "@/lib/member-voters";
import { FEEDBACK_MAX, isAnswered, type VoterAnswer } from "@/lib/voter-check";
import { SignOutButton } from "./SignOutButton";

type SaveState = "typing" | "saving" | "saved" | "error" | "signin";

function Choice({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors ${
        selected ? "border-[#138A4E] bg-[#138A4E] text-white" : "border-[#D3DED9] bg-white text-[#0E2A26]"
      }`}
    >
      {selected && <Check className="h-4 w-4 shrink-0 stroke-[3]" />}
      {label}
    </button>
  );
}

export function VoterFormClient({
  appName,
  token,
  memberName,
  boothName,
  voters,
}: {
  appName: string;
  token: string;
  memberName: string;
  boothName: string;
  voters: FormVoter[];
}) {
  const [answers, setAnswers] = useState<Record<string, VoterAnswer>>(() =>
    Object.fromEntries(voters.map((v) => [v.id, v.answer]))
  );
  const [states, setStates] = useState<Record<string, SaveState>>({});
  const [query, setQuery] = useState("");
  // The voters shown under "Not checked" are fixed when the tab is tapped, so a card
  // does not vanish while the member is still filling it in.
  const [pending, setPending] = useState<Set<string> | null>(null);

  const latest = useRef(new Map(voters.map((v) => [v.id, v.answer])));
  const saved = useRef(new Map(voters.map((v) => [v.id, v.answer])));
  const busy = useRef(new Set<string>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const mark = (id: string, state: SaveState) => setStates((s) => ({ ...s, [id]: state }));

  // One request at a time for each voter, always ending with the newest answer.
  async function flush(id: string) {
    clearTimeout(timers.current.get(id));
    if (busy.current.has(id)) return;
    busy.current.add(id);
    try {
      let answer = latest.current.get(id)!;
      while (answer !== saved.current.get(id) && answer.fromBooth !== null) {
        mark(id, "saving");
        const res = await fetch(`/api/m/${encodeURIComponent(token)}/voters`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ recipientId: id, ...answer }),
          keepalive: true,
        });
        if (!res.ok) {
          mark(id, res.status === 401 ? "signin" : "error");
          return;
        }
        saved.current.set(id, answer);
        answer = latest.current.get(id)!;
        mark(id, "saved");
      }
    } catch {
      mark(id, "error");
    } finally {
      busy.current.delete(id);
    }
  }

  function change(id: string, patch: Partial<VoterAnswer>, typing = false) {
    const next = { ...latest.current.get(id)!, ...patch };
    latest.current.set(id, next);
    setAnswers((a) => ({ ...a, [id]: next }));
    clearTimeout(timers.current.get(id));
    if (typing) {
      mark(id, "typing");
      timers.current.set(id, setTimeout(() => void flush(id), 1500));
    } else {
      void flush(id);
    }
  }

  // Save anything still unsaved when the page is closed or put away.
  const flushAll = useRef(() => {});
  useEffect(() => {
    flushAll.current = () => {
      for (const [id, answer] of latest.current) {
        if (answer !== saved.current.get(id)) void flush(id);
      }
    };
  });
  useEffect(() => {
    const save = () => flushAll.current();
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", save);
    return () => {
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", save);
      save();
    };
  }, []);

  const notChecked = voters.filter((v) => !isAnswered(answers[v.id]));
  const done = voters.length - notChecked.length;
  const percent = voters.length ? Math.round((done / voters.length) * 100) : 0;
  const q = query.trim().toLowerCase();
  const shown = voters.filter(
    (v) =>
      (!pending || pending.has(v.id)) &&
      (!q || v.name.toLowerCase().includes(q) || (v.voterId ?? "").toLowerCase().includes(q))
  );
  const tab = (on: boolean) =>
    `min-h-[44px] flex-1 rounded-full text-sm font-semibold ${on ? "bg-[#0B3D36] text-white" : "text-[#55706A]"}`;

  return (
    <main className="min-h-screen bg-[#F1F5F3] pb-12">
      <header className="bg-[#0B3D36] px-4 pb-6 pt-5 text-white">
        <div className="mx-auto max-w-lg">
          <div className="mb-3 flex items-center justify-between gap-2">
            <Link
              href={`/m/${token}`}
              className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-[#8FE3B5]"
            >
              <ArrowLeft className="h-4 w-4" />
              Today&apos;s messages
            </Link>
            <SignOutButton />
          </div>
          <p className="text-sm font-semibold text-[#8FE3B5]">{appName}</p>
          <h1 className="text-2xl font-bold">My voters</h1>
          <p className="mt-1 text-sm text-white/75">
            {memberName} • {boothName}
          </p>
          <div className="mt-4 rounded-2xl bg-white/10 p-4">
            <p className="mb-2 text-lg font-bold">
              {done} of {voters.length} voters checked
            </p>
            <div className="h-3 w-full overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-[#138A4E]" style={{ width: `${percent}%` }} />
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-lg space-y-3 px-4 pt-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55706A]" />
          <input
            type="search"
            aria-label="Search voters"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or voter ID"
            className="min-h-[48px] w-full rounded-full border border-[#D3DED9] bg-white pl-11 pr-4 text-base"
          />
        </div>
        <div className="flex gap-1 rounded-full border border-[#D3DED9] bg-white p-1">
          <button type="button" aria-pressed={!pending} className={tab(!pending)} onClick={() => setPending(null)}>
            All ({voters.length})
          </button>
          <button
            type="button"
            aria-pressed={Boolean(pending)}
            className={tab(Boolean(pending))}
            onClick={() => setPending(new Set(notChecked.map((v) => v.id)))}
          >
            Not checked ({notChecked.length})
          </button>
        </div>

        {shown.length === 0 && (
          <p className="rounded-2xl border border-[#D3DED9] bg-white p-6 text-center text-[#55706A]">
            {voters.length === 0 ? "No voters are on your list yet." : "No voters to show."}
          </p>
        )}

        <ul className="space-y-3">
          {shown.map((v) => {
            const a = answers[v.id];
            const state = states[v.id];
            return (
              <li
                key={v.id}
                className={`rounded-2xl border bg-white p-4 ${isAnswered(a) ? "border-[#B9DFCA]" : "border-[#D3DED9]"}`}
              >
                <p className="text-lg font-semibold leading-snug text-[#0E2A26]">{v.name}</p>
                <p className="text-xs text-[#55706A]">
                  {v.voterId}
                  {v.constituency && v.constituency !== "Poriem" ? ` • ${v.constituency}` : ""}
                </p>

                <div role="group" aria-label={`Booth of ${v.name}`} className="mt-3 flex gap-2">
                  <Choice label="From my booth" selected={a.fromBooth === true} onClick={() => change(v.id, { fromBooth: true })} />
                  <Choice label="Not from my booth" selected={a.fromBooth === false} onClick={() => change(v.id, { fromBooth: false })} />
                </div>

                {a.fromBooth === true && (
                  <div role="group" aria-label={`Meeting with ${v.name}`} className="mt-4">
                    <p className="mb-2 text-sm font-semibold">Did you meet this voter personally?</p>
                    <div className="flex gap-2">
                      <Choice label="Yes" selected={a.met === true} onClick={() => change(v.id, { met: true })} />
                      <Choice label="No" selected={a.met === false} onClick={() => change(v.id, { met: false })} />
                    </div>
                  </div>
                )}

                {a.fromBooth === true && a.met === true && (
                  <label className="mt-4 block">
                    <span className="mb-2 block text-sm font-semibold">What did the voter say?</span>
                    <textarea
                      rows={3}
                      maxLength={FEEDBACK_MAX}
                      value={a.feedback}
                      onChange={(e) => change(v.id, { feedback: e.target.value }, true)}
                      onBlur={() => void flush(v.id)}
                      placeholder="Write the voter's response"
                      className="w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] p-3 text-base"
                    />
                  </label>
                )}

                <div aria-live="polite" className="mt-2 text-sm">
                  {state === "typing" && <span className="text-[#55706A]">Not saved yet…</span>}
                  {state === "saving" && <span className="text-[#55706A]">Saving…</span>}
                  {state === "saved" && (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#0B5F36]">
                      <Check className="h-4 w-4" />
                      Saved
                    </span>
                  )}
                  {(state === "error" || state === "signin") && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FDF3E3] px-3 py-2 text-[#8A5200]">
                      <span className="inline-flex items-center gap-1.5">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        {state === "signin" ? "Please sign in again" : "Couldn't save"}
                      </span>
                      {state === "signin" ? (
                        <Link
                          href={`/m/login?next=${encodeURIComponent(`/m/${token}/voters`)}`}
                          className="rounded-full bg-[#E9A23B] px-3.5 py-2 font-bold text-white"
                        >
                          Sign in
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void flush(v.id)}
                          className="min-h-[40px] rounded-full bg-[#E9A23B] px-3.5 font-bold text-white"
                        >
                          Tap to retry
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
