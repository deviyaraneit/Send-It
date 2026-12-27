"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { AdminShell } from "./AdminShell";

interface Voter {
  id: string;
  name: string;
  phone: string | null;
  optedOut: boolean;
  sharesWith: string | null;
  constituency: string | null;
  answer: { fromBooth: boolean | null; met: boolean | null; feedback: string };
}

interface MemberData {
  member: { name: string; phone: string; boothName: string };
  recipients: Voter[];
}

const button =
  "inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#D3DED9] bg-white px-3.5 text-xs font-semibold hover:bg-[#F1F5F3] disabled:opacity-50";

export function MemberVotersClient({ appName, memberId }: { appName: string; memberId: string }) {
  const [data, setData] = useState<MemberData | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  // id "" means a new voter is being added
  const [form, setForm] = useState<{ id: string; name: string; phone: string } | null>(null);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/members/${memberId}/recipients`);
      if (!res.ok) throw new Error();
      setData((await res.json()) as MemberData);
    } catch {
      setError("Could not load the voters. Please refresh.");
    }
  }, [memberId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function call(url: string, method: string, body?: unknown) {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as {
      error?: string;
      kept?: boolean;
      sharedWith?: string | null;
    };
    if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
    return json;
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setFormError("");
    try {
      const body = { name: form.name, phone: form.phone };
      const result = form.id
        ? await call(`/api/admin/recipients/${form.id}`, "PATCH", body)
        : await call(`/api/admin/members/${memberId}/recipients`, "POST", body);
      setForm(null);
      setNotice(
        result.sharedWith
          ? `That number belongs to ${result.sharedWith}, so this voter was saved as "Number needed".`
          : form.id ? "Voter updated." : "Voter added."
      );
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  async function act(run: () => Promise<string>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setNotice(await run());
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const remove = (v: Voter) => {
    if (!window.confirm(`Remove ${v.name} from this member's list?`)) return;
    void act(async () => {
      const json = await call(`/api/admin/recipients/${v.id}`, "DELETE");
      return json.kept
        ? `${v.name} was removed from the list. Past messages are kept in reports.`
        : `${v.name} was removed.`;
    });
  };

  const restore = (v: Voter) =>
    void act(async () => {
      await call(`/api/admin/recipients/${v.id}`, "PATCH", { optedOut: false });
      return `${v.name} is back on the list.`;
    });

  const moveNumberTo = (v: Voter) =>
    void act(async () => {
      await call(`/api/admin/recipients/${v.id}`, "PATCH", { useSharedNumber: true });
      return `Messages for the family now go to ${v.name}.`;
    });

  const q = query.trim().toLowerCase();
  const voters = data?.recipients ?? [];
  const shown = voters.filter((v) => !q || v.name.toLowerCase().includes(q) || (v.phone ?? "").includes(q));
  const listed = voters.filter((v) => !v.optedOut);
  const activeCount = listed.filter((v) => v.phone).length;
  const neededCount = listed.length - activeCount;
  const removedCount = voters.length - listed.length;
  const nameById = new Map(voters.map((v) => [v.id, v.name]));

  return (
    <AdminShell
      appName={appName}
      title={data ? data.member.name : "Member"}
      subtitle={
        data
          ? `${data.member.boothName} • ${data.member.phone || "no number yet"} • ${activeCount} voters with a number${neededCount ? ` • ${neededCount} need a number` : ""}${removedCount ? ` (${removedCount} removed)` : ""}`
          : "Loading…"
      }
      actions={
        <button
          type="button"
          onClick={() => {
            setFormError("");
            setForm({ id: "", name: "", phone: "" });
          }}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0B3D36] px-5 text-sm font-semibold text-white hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          Add voter
        </button>
      }
    >
      <Link href="/admin/members" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B5F36]">
        <ArrowLeft className="h-4 w-4" />
        All members
      </Link>

      {error && (
        <div role="alert" className="mb-4 rounded-2xl bg-[#FDF3E3] px-4 py-3 text-sm font-medium text-[#8A5200]">{error}</div>
      )}
      {notice && (
        <div role="status" className="mb-4 rounded-2xl bg-[#DDF2E6] px-4 py-3 text-sm font-medium text-[#0B5F36]">{notice}</div>
      )}

      <section className="overflow-hidden rounded-3xl border border-[#D3DED9] bg-white">
        <div className="relative border-b border-[#D3DED9] p-4">
          <Search className="pointer-events-none absolute left-8 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55706A]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search voter name or phone..."
            className="min-h-[44px] w-full rounded-full border border-[#D3DED9] bg-[#F8FAF9] pl-10 pr-4 text-sm"
          />
        </div>
        <ul className="divide-y divide-[#D3DED9]">
          {shown.length === 0 ? (
            <li className="px-5 py-8 text-center text-sm text-[#55706A]">{data ? "No voters found." : "Loading…"}</li>
          ) : (
            shown.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <div className={v.optedOut ? "text-[#55706A] line-through" : ""}>
                  <div className="text-sm font-semibold">
                    {v.name}
                    {v.constituency && v.constituency !== "Poriem" && (
                      <span className="ml-2 rounded-full bg-[#E6ECE9] px-2 py-0.5 text-xs font-medium text-[#55706A]">
                        {v.constituency}
                      </span>
                    )}
                  </div>
                  {v.phone ? (
                    <div className="font-mono text-xs text-[#55706A]">{v.phone}</div>
                  ) : (
                    <div className="text-xs font-semibold text-[#8A5200]">
                      Number needed
                      {v.sharesWith && nameById.has(v.sharesWith)
                        ? ` • shares with ${nameById.get(v.sharesWith)}`
                        : ""}
                    </div>
                  )}
                  {v.answer.fromBooth !== null && (
                    <div className="mt-1 text-xs text-[#0B5F36]">
                      {v.answer.fromBooth ? "From booth" : "Not from booth"}
                      {v.answer.met === null ? "" : v.answer.met ? " • Met" : " • Not met"}
                      {v.answer.feedback && <span className="block text-[#55706A]">&ldquo;{v.answer.feedback}&rdquo;</span>}
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  {v.optedOut ? (
                    <button type="button" disabled={busy} onClick={() => restore(v)} className={button}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restore
                    </button>
                  ) : (
                    <>
                      {!v.phone && v.sharesWith && nameById.has(v.sharesWith) && (
                        <button type="button" disabled={busy} onClick={() => moveNumberTo(v)} className={button}>
                          Send to this person
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setFormError("");
                          setForm({ id: v.id, name: v.name, phone: (v.phone ?? "").slice(-10) });
                        }}
                        className={button}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button type="button" disabled={busy} onClick={() => remove(v)} className={`${button} text-[#8A5200]`}>
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))
          )}
        </ul>
      </section>

      {form && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={form.id ? "Edit voter" : "Add voter"}
          onKeyDown={(e) => e.key === "Escape" && setForm(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
        >
          <form onSubmit={(e) => void save(e)} className="w-full max-w-sm rounded-3xl bg-white p-6">
            <h2 className="mb-4 text-lg font-bold">{form.id ? "Edit voter" : "Add voter"}</h2>
            {formError && (
              <div role="alert" className="mb-4 rounded-2xl bg-[#FDF3E3] px-4 py-3 text-sm font-medium text-[#8A5200]">{formError}</div>
            )}
            <label className="mb-1 block text-sm font-semibold" htmlFor="voter-name">Name</label>
            <input
              id="voter-name"
              autoFocus
              required
              maxLength={100}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mb-4 min-h-[44px] w-full rounded-2xl border border-[#D3DED9] px-4 text-sm"
            />
            <label className="mb-1 block text-sm font-semibold" htmlFor="voter-phone">Phone number (leave blank if not known)</label>
            <input
              id="voter-phone"
              type="tel"
              inputMode="numeric"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="mb-5 min-h-[44px] w-full rounded-2xl border border-[#D3DED9] px-4 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setForm(null)} className={button}>Cancel</button>
              <button type="submit" disabled={busy} className="min-h-[40px] rounded-full bg-[#0B3D36] px-6 text-sm font-semibold text-white disabled:opacity-60">
                {busy ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminShell>
  );
}
