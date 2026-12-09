"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Download, RefreshCw, Search } from "lucide-react";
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
        !m.member_phone.includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [members, search, boothFilter]);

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
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#7C2D12] px-5 py-2 text-sm font-semibold text-white hover:opacity-90"
        >
          <Download className="h-4 w-4" />
          Export All Links (CSV)
        </a>
      }
    >
      <section className="rounded-3xl border border-[#E8DDD6] bg-white overflow-hidden">
        <div className="border-b border-[#E8DDD6] p-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B5A50]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search member name or phone..."
              className="min-h-[44px] w-full rounded-full border border-[#E8DDD6] bg-[#FCF9F7] pl-10 pr-4 text-sm"
            />
          </div>

          <select
            value={boothFilter}
            onChange={(e) => setBoothFilter(e.target.value)}
            className="min-h-[44px] rounded-full border border-[#E8DDD6] bg-[#FCF9F7] px-4 text-sm"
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
        <div className="divide-y divide-[#E8DDD6] md:hidden">
          {loading ? (
            <p className="px-5 py-8 text-center text-sm text-[#6B5A50]">
              Loading members...
            </p>
          ) : filtered.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-[#6B5A50]">
              No members found.
            </p>
          ) : (
            filtered.map((m) => (
              <div key={m.member_id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#1F140E]">
                      {m.member_name}
                    </p>
                    <p className="truncate text-xs text-[#6B5A50]">
                      {m.booth_name} •{" "}
                      <span className="font-mono">{m.member_phone}</span>
                    </p>
                    <p className="mt-1 text-xs text-[#6B5A50]">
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
                        ? "bg-[#FFEDD5] text-[#9A3412]"
                        : "bg-[#EFE9E4] text-[#6B5A50]"
                    }`}
                  >
                    {m.active ? "Active" : "Inactive"}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">

                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(m.link);
                      setCopiedId(m.member_id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#E8DDD6] bg-white px-3 py-2 text-xs font-semibold text-[#1F140E]"
                  >
                    {copiedId === m.member_id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#F47216]" />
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
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#E8DDD6] bg-white px-3.5 py-2 text-xs font-semibold text-[#8A5200]"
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
            <thead className="bg-[#FCF9F7] text-xs font-bold uppercase tracking-wider text-[#6B5A50]">
              <tr>
                <th className="px-5 py-3">Member</th>
                <th className="px-5 py-3">Booth</th>
                <th className="px-5 py-3">Phone</th>
                <th className="px-5 py-3">Recipients</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DDD6]">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-[#6B5A50]"
                  >
                    Loading members...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-[#6B5A50]"
                  >
                    No members found.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr key={m.member_id} className="hover:bg-[#FCF9F7]">
                    <td className="px-5 py-3.5 font-semibold text-[#1F140E]">
                      {m.member_name}
                    </td>
                    <td className="px-5 py-3.5 text-[#6B5A50]">
                      {m.booth_name}
                    </td>
                    <td className="px-5 py-3.5 text-[#6B5A50]">
                      <div className="font-mono text-xs">{m.member_phone}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      {m.active_recipients}
                      {m.opted_out_recipients > 0 && (
                        <span className="ml-1 text-xs text-[#6B5A50]">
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
                            ? "bg-[#FFEDD5] text-[#9A3412]"
                            : "bg-[#EFE9E4] text-[#6B5A50]"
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
                            void navigator.clipboard.writeText(m.link);
                            setCopiedId(m.member_id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E8DDD6] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1F140E] hover:bg-[#FAF7F5]"
                        >
                          {copiedId === m.member_id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#F47216]" />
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
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E8DDD6] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#8A5200] hover:bg-[#FDF3E3]"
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

    </AdminShell>
  );
}
