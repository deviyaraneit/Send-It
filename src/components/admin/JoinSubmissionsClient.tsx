"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { AdminShell } from "./AdminShell";

interface Submission {
  id: string;
  name: string;
  boothNumber: number;
  whatsapp: string;
  address: string;
  photoUrl: string | null;
  submitCount: number;
  createdAt: string;
  updatedAt: string;
}

export function JoinSubmissionsClient({ appName }: { appName: string }) {
  const [rows, setRows] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [booth, setBooth] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin/join");
        const data = (await res.json()) as { submissions?: Submission[]; error?: string };
        if (cancelled) return;
        if (!res.ok) setError(data.error ?? "Could not load submissions.");
        else setRows(data.submissions ?? []);
      } catch {
        if (!cancelled) setError("Network error. Please refresh.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (booth && String(r.boothNumber) !== booth) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.whatsapp.includes(q) ||
        r.address.toLowerCase().includes(q)
      );
    });
  }, [rows, query, booth]);

  const boothsWithEntries = useMemo(
    () => new Set(rows.map((r) => r.boothNumber)).size,
    [rows]
  );

  return (
    <AdminShell
      appName={appName}
      title="Join form submissions"
      subtitle="Details submitted through the /join form. Kept separate from your members list."
      actions={
        <a
          href="/api/admin/join/export"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#0B3D36] px-4 text-sm font-semibold text-white hover:opacity-90"
        >
          <Download className="h-4 w-4" />
          Download CSV
        </a>
      }
    >
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#D3DED9] bg-white p-4">
          <div className="text-2xl font-bold">{rows.length}</div>
          <div className="text-sm text-[#55706A]">Submissions</div>
        </div>
        <div className="rounded-2xl border border-[#D3DED9] bg-white p-4">
          <div className="text-2xl font-bold">{boothsWithEntries}</div>
          <div className="text-sm text-[#55706A]">Booths with entries</div>
        </div>
      </div>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55706A]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, number or address"
            className="min-h-[44px] w-full rounded-2xl border border-[#D3DED9] bg-white pl-9 pr-4 text-sm outline-none focus:border-[#0B3D36]"
          />
        </div>
        <select
          value={booth}
          onChange={(e) => setBooth(e.target.value)}
          className="min-h-[44px] rounded-2xl border border-[#D3DED9] bg-white px-4 text-sm outline-none focus:border-[#0B3D36]"
        >
          <option value="">All booths</option>
          {Array.from({ length: 61 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              Booth {n}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="mb-5 rounded-2xl bg-[#FDF3E3] px-4 py-3 text-sm font-medium text-[#8A5200]">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-[#55706A]">Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-[#55706A]">No submissions yet.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="flex gap-3 rounded-2xl border border-[#D3DED9] bg-white p-3"
            >
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#F1F5F3]">
                {r.photoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={r.photoUrl}
                    alt={r.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="min-w-0 text-sm">
                <div className="truncate font-semibold">{r.name}</div>
                <div className="text-[#0B5F36]">Booth {r.boothNumber}</div>
                <div className="text-[#55706A]">{r.whatsapp}</div>
                <div className="line-clamp-2 text-[#55706A]">{r.address}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </AdminShell>
  );
}
