"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Download, Mail, RefreshCw, Search, X } from "lucide-react";
import { AdminShell } from "./AdminShell";

interface MemberDirectoryItem {
  member_id: string;
  member_name: string;
  member_phone: string;
  member_email: string | null;
  token: string;
  active: boolean;
  booth_id: string;
  booth_name: string;
  active_recipients: number;
  opted_out_recipients: number;
  link: string;
}

export function MembersClient({
  appName,
  initialMembers,
}: {
  appName: string;
  initialMembers: MemberDirectoryItem[];
}) {
  const [members, setMembers] = useState<MemberDirectoryItem[]>(initialMembers);
  const [loading] = useState(false);
  const [search, setSearch] = useState("");
  const [boothFilter, setBoothFilter] = useState("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingMember, setEditingMember] =
    useState<MemberDirectoryItem | null>(null);
  const [emailInput, setEmailInput] = useState("");
  const [emailError, setEmailError] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);

  const booths = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) {
      map.set(m.booth_id, m.booth_name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [members]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (boothFilter !== "all" && m.booth_id !== boothFilter) return false;
      if (
        q &&
        !m.member_name.toLowerCase().includes(q) &&
        !m.member_phone.includes(q) &&
        !(m.member_email ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [members, search, boothFilter]);

  async function saveMemberEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMember) return;
    setSavingEmail(true);
    setEmailError("");
    try {
      const res = await fetch(`/api/admin/members/${editingMember.member_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailInput }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        member?: { email: string | null };
      };
      if (!res.ok) {
        setEmailError(json.error || "Could not update email.");
        return;
      }
      setMembers((prev) =>
        prev.map((m) =>
          m.member_id === editingMember.member_id
            ? { ...m, member_email: json.member?.email ?? null }
            : m
        )
      );
      setEditingMember(null);
    } catch {
      setEmailError("Network error while saving email.");
    } finally {
      setSavingEmail(false);
    }
  }

  async function regenerateToken(member: MemberDirectoryItem) {
    if (
      !window.confirm(
        `Regenerate link for ${member.member_name}? Their old link will stop working immediately.`
      )
    ) {
      return;
    }

    setBusyId(member.member_id);
    try {
      const res = await fetch(
        `/api/admin/members/${member.member_id}/regenerate-token`,
        { method: "POST" }
      );
      if (res.ok) {
        const json = (await res.json()) as { token: string; link: string };
        setMembers((prev) =>
          prev.map((m) =>
            m.member_id === member.member_id
              ? { ...m, token: json.token, link: json.link }
              : m
          )
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  async function toggleActive(member: MemberDirectoryItem) {
    setBusyId(member.member_id);
    try {
      const res = await fetch(`/api/admin/members/${member.member_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !member.active }),
      });
      if (res.ok) {
        setMembers((prev) =>
          prev.map((m) =>
            m.member_id === member.member_id ? { ...m, active: !m.active } : m
          )
        );
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AdminShell
      appName={appName}
      title="Members & Personal Links"
      subtitle="Export every member's private link or regenerate a token if a link leaks."
      actions={
        <a
          href="/api/admin/members/export"
          download="member-links.csv"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0B3D36] px-5 py-2 text-sm font-semibold text-white hover:opacity-90"
        >
          <Download className="h-4 w-4" />
          Export All Links (CSV)
        </a>
      }
    >
      <section className="rounded-3xl border border-[#D3DED9] bg-white overflow-hidden">
        <div className="border-b border-[#D3DED9] p-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55706A]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search member name or phone..."
              className="min-h-[44px] w-full rounded-full border border-[#D3DED9] bg-[#F8FAF9] pl-10 pr-4 text-sm"
            />
          </div>

          <select
            value={boothFilter}
            onChange={(e) => setBoothFilter(e.target.value)}
            className="min-h-[44px] rounded-full border border-[#D3DED9] bg-[#F8FAF9] px-4 text-sm"
          >
            <option value="all">All booths ({members.length})</option>
            {booths.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        {/* Mobile cards */}
        <div className="divide-y divide-[#D3DED9] md:hidden">
          {loading ? (
            <p className="px-5 py-8 text-center text-sm text-[#55706A]">
              Loading members...
            </p>
          ) : filtered.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-[#55706A]">
              No members found.
            </p>
          ) : (
            filtered.map((m) => (
              <div key={m.member_id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#0E2A26]">
                      {m.member_name}
                    </p>
                    <p className="truncate text-xs text-[#55706A]">
                      {m.booth_name} •{" "}
                      <span className="font-mono">{m.member_phone}</span>
                    </p>
                    <p className="mt-1 truncate text-xs text-[#0B5F36]">
                      {m.member_email || "No Google email set"}
                    </p>
                    <p className="mt-1 text-xs text-[#55706A]">
                      {m.active_recipients} active recipients
                      {m.opted_out_recipients > 0
                        ? ` (${m.opted_out_recipients} opted out)`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === m.member_id}
                    onClick={() => void toggleActive(m)}
                    className={`min-h-[36px] shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                      m.active
                        ? "bg-[#DDF2E6] text-[#0B5F36]"
                        : "bg-[#E6ECE9] text-[#55706A]"
                    }`}
                  >
                    {m.active ? "Active" : "Inactive"}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMember(m);
                      setEmailInput(m.member_email ?? "");
                      setEmailError("");
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#D3DED9] bg-white px-3 py-2 text-xs font-semibold text-[#0E2A26]"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Email
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(m.link);
                      setCopiedId(m.member_id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#D3DED9] bg-white px-3 py-2 text-xs font-semibold text-[#0E2A26]"
                  >
                    {copiedId === m.member_id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#138A4E]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy link
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={busyId === m.member_id}
                    onClick={() => void regenerateToken(m)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#D3DED9] bg-white px-3.5 py-2 text-xs font-semibold text-[#8A5200]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    New token
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F8FAF9] text-xs font-bold uppercase tracking-wider text-[#55706A]">
              <tr>
                <th className="px-5 py-3">Member</th>
                <th className="px-5 py-3">Booth</th>
                <th className="px-5 py-3">Phone / Google Email</th>
                <th className="px-5 py-3">Recipients</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D3DED9]">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-[#55706A]"
                  >
                    Loading members...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-[#55706A]"
                  >
                    No members found.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr key={m.member_id} className="hover:bg-[#F8FAF9]">
                    <td className="px-5 py-3.5 font-semibold text-[#0E2A26]">
                      {m.member_name}
                    </td>
                    <td className="px-5 py-3.5 text-[#55706A]">
                      {m.booth_name}
                    </td>
                    <td className="px-5 py-3.5 text-[#55706A]">
                      <div className="font-mono text-xs">{m.member_phone}</div>
                      <div className="text-xs text-[#0B5F36]">
                        {m.member_email || (
                          <span className="text-[#8A5200]">No email set</span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      {m.active_recipients}
                      {m.opted_out_recipients > 0 && (
                        <span className="ml-1 text-xs text-[#55706A]">
                          ({m.opted_out_recipients} opted out)
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        disabled={busyId === m.member_id}
                        onClick={() => void toggleActive(m)}
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          m.active
                            ? "bg-[#DDF2E6] text-[#0B5F36]"
                            : "bg-[#E6ECE9] text-[#55706A]"
                        }`}
                      >
                        {m.active ? "Active" : "Inactive"}
                      </button>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMember(m);
                            setEmailInput(m.member_email ?? "");
                            setEmailError("");
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#D3DED9] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0E2A26] hover:bg-[#F1F5F3]"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          Email
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(m.link);
                            setCopiedId(m.member_id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#D3DED9] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0E2A26] hover:bg-[#F1F5F3]"
                        >
                          {copiedId === m.member_id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#138A4E]" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copy link
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={busyId === m.member_id}
                          onClick={() => void regenerateToken(m)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#D3DED9] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#8A5200] hover:bg-[#FDF3E3]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          New token
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {editingMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setEditingMember(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[#D3DED9] bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-[#0E2A26]">
                Google Email — {editingMember.member_name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F1F5F3]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#55706A] mb-4">
              Only this Google account will be allowed to sign in and access{" "}
              {editingMember.member_name}&apos;s dashboard.
            </p>
            <form onSubmit={saveMemberEmail} className="space-y-4">
              <input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="member@gmail.com"
                className="min-h-[46px] w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] px-4 text-sm"
              />
              {emailError && (
                <p className="rounded-xl bg-[#FDF3E3] px-3 py-2 text-xs font-medium text-[#8A5200]">
                  {emailError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="min-h-[44px] rounded-full border border-[#D3DED9] px-5 py-2 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEmail}
                  className="min-h-[44px] rounded-full bg-[#0B3D36] px-6 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {savingEmail ? "Saving..." : "Save Email"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
