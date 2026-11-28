"use client";

import { useCallback, useState } from "react";
import { Search, UserMinus, RotateCcw } from "lucide-react";
import { AdminShell } from "./AdminShell";

interface OptOutRecipient {
  id: string;
  name: string;
  phone: string;
  optedOut: boolean;
  memberName: string;
  boothName: string;
}

export function OptOutsClient({
  appName,
  initialOptedOut,
}: {
  appName: string;
  initialOptedOut: OptOutRecipient[];
}) {
  const [optedOut, setOptedOut] = useState<OptOutRecipient[]>(initialOptedOut);
  const [searchResults, setSearchResults] = useState<OptOutRecipient[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);

  const [bulkText, setBulkText] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkResult, setBulkResult] = useState<{
    submittedValidNumbers: number;
    matchedNumbers: number;
    updatedRows: number;
    unmatchedNumbers: string[];
    invalidInputs: string[];
  } | null>(null);

  const loadData = useCallback(async (searchQuery: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/opt-outs?q=${encodeURIComponent(searchQuery)}`
      );
      if (res.ok) {
        const json = (await res.json()) as {
          optedOut: OptOutRecipient[];
          searchResults: OptOutRecipient[];
        };
        setOptedOut(json.optedOut);
        setSearchResults(json.searchResults);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  async function toggleOptOut(recipientId: string, nextVal: boolean) {
    const res = await fetch("/api/admin/opt-outs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "set",
        recipientId,
        optedOut: nextVal,
      }),
    });

    if (res.ok) {
      await loadData(query);
    }
  }

  async function handleBulkSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!bulkText.trim()) return;
    setBulkBusy(true);
    setBulkResult(null);

    try {
      const res = await fetch("/api/admin/opt-outs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bulk_opt_out",
          numbersText: bulkText,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as typeof bulkResult;
        setBulkResult(json);
        setBulkText("");
        await loadData(query);
      }
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <AdminShell
      appName={appName}
      title="Opt-outs"
      subtitle="Opted-out people immediately disappear from member outreach lists and daily target counts."
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Search & single opt-out */}
        <section className="lg:col-span-6 rounded-3xl border border-[#D3DED9] bg-white p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#0E2A26]">
            Find a Person to Opt Out
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadData(query);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55706A]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or phone (min 2 chars)..."
                className="min-h-[44px] w-full rounded-full border border-[#D3DED9] bg-[#F8FAF9] pl-10 pr-4 text-sm"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] rounded-full bg-[#0B3D36] px-5 py-2 text-sm font-semibold text-white"
            >
              Search
            </button>
          </form>

          {searchResults.length > 0 && (
            <ul className="divide-y divide-[#D3DED9] border-t border-[#D3DED9]">
              {searchResults.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="font-semibold text-[#0E2A26]">{r.name}</p>
                    <p className="text-xs text-[#55706A]">
                      <span className="font-mono">{r.phone}</span> •{" "}
                      {r.memberName} ({r.boothName})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleOptOut(r.id, !r.optedOut)}
                    className={`min-h-[38px] shrink-0 rounded-full px-4 py-1.5 text-xs font-bold ${
                      r.optedOut
                        ? "border border-[#D3DED9] bg-white text-[#55706A]"
                        : "bg-[#FDF3E3] text-[#8A5200] border border-[#E9A23B]/40"
                    }`}
                  >
                    {r.optedOut ? "Re-enable" : "Opt out"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Bulk opt-out */}
        <section className="lg:col-span-6 rounded-3xl border border-[#D3DED9] bg-white p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#0E2A26] flex items-center gap-2">
            <UserMinus className="h-5 w-5 text-[#8A5200]" />
            Bulk Mark Opt-outs
          </h2>
          <form onSubmit={handleBulkSubmit} className="space-y-3">
            <textarea
              rows={5}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={"Paste phone numbers (one per line or comma-separated)\n9876543210\n919876543211"}
              className="w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] p-3.5 text-sm font-mono"
            />
            <button
              type="submit"
              disabled={bulkBusy || !bulkText.trim()}
              className="min-h-[44px] rounded-full bg-[#0B3D36] px-6 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {bulkBusy ? "Updating..." : "Mark Opted Out"}
            </button>
          </form>

          {bulkResult && (
            <div className="rounded-2xl bg-[#DDF2E6] p-4 text-sm text-[#0B5F36] space-y-1">
              <p className="font-bold">
                Updated {bulkResult.updatedRows} recipient record(s) across{" "}
                {bulkResult.matchedNumbers} phone number(s).
              </p>
              {bulkResult.unmatchedNumbers.length > 0 && (
                <p className="text-xs">
                  Unmatched valid numbers: {bulkResult.unmatchedNumbers.join(", ")}
                </p>
              )}
              {bulkResult.invalidInputs.length > 0 && (
                <p className="text-xs text-[#8A5200]">
                  Invalid inputs skipped: {bulkResult.invalidInputs.join(", ")}
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Currently opted out */}
      <section className="mt-8 rounded-3xl border border-[#D3DED9] bg-white overflow-hidden">
        <div className="border-b border-[#D3DED9] px-6 py-4">
          <h2 className="text-lg font-bold text-[#0E2A26]">
            Currently Opted Out ({optedOut.length})
          </h2>
        </div>

        {/* Mobile cards */}
        <div className="divide-y divide-[#D3DED9] md:hidden">
          {loading ? (
            <p className="px-5 py-8 text-center text-sm text-[#55706A]">
              Loading...
            </p>
          ) : optedOut.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-[#55706A]">
              No opted-out recipients.
            </p>
          ) : (
            optedOut.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#0E2A26]">
                    {r.name}
                  </p>
                  <p className="font-mono text-xs text-[#55706A]">{r.phone}</p>
                  <p className="truncate text-xs text-[#55706A]">
                    {r.memberName} ({r.boothName})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleOptOut(r.id, false)}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-[#D3DED9] px-4 py-2 text-xs font-semibold text-[#0E2A26] hover:bg-[#F1F5F3]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore
                </button>
              </div>
            ))
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F8FAF9] text-xs font-bold uppercase tracking-wider text-[#55706A]">
              <tr>
                <th className="px-5 py-3">Recipient</th>
                <th className="px-5 py-3">Phone</th>
                <th className="px-5 py-3">Member</th>
                <th className="px-5 py-3">Booth</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D3DED9]">
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-8 text-center text-[#55706A]"
                  >
                    Loading...
                  </td>
                </tr>
              ) : optedOut.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-8 text-center text-[#55706A]"
                  >
                    No opted-out recipients.
                  </td>
                </tr>
              ) : (
                optedOut.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-3.5 font-semibold text-[#0E2A26]">
                      {r.name}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#55706A]">
                      {r.phone}
                    </td>
                    <td className="px-5 py-3.5 text-[#55706A]">
                      {r.memberName}
                    </td>
                    <td className="px-5 py-3.5 text-[#55706A]">
                      {r.boothName}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => void toggleOptOut(r.id, false)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#D3DED9] px-3.5 py-1.5 text-xs font-semibold text-[#0E2A26] hover:bg-[#F1F5F3]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore
                      </button>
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
