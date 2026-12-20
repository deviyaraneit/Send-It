"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { buildZip, photoFileName, uniqueFileName } from "@/lib/zip";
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

  const [downloading, setDownloading] = useState("");

  function saveBlob(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  /** Photo links expire after an hour, so fetch fresh ones before downloading. */
  async function freshPhotoUrls(): Promise<Map<string, string>> {
    const res = await fetch("/api/admin/join");
    if (!res.ok) throw new Error("list");
    const data = (await res.json()) as { submissions: Submission[] };
    return new Map(
      data.submissions.flatMap((s) => (s.photoUrl ? [[s.id, s.photoUrl] as const] : []))
    );
  }

  async function fetchPhoto(url: string): Promise<Blob> {
    const res = await fetch(url);
    if (!res.ok) throw new Error("photo");
    return res.blob();
  }

  async function downloadOne(row: Submission) {
    setError("");
    try {
      const url = (await freshPhotoUrls()).get(row.id);
      if (!url) throw new Error("photo");
      saveBlob(await fetchPhoto(url), photoFileName(row.name, row.boothNumber));
    } catch {
      setError(`Could not download the photo of ${row.name}. Please try again.`);
    }
  }

  async function downloadAll(list: Submission[]) {
    setError("");
    setDownloading("Preparing…");
    try {
      const urls = await freshPhotoUrls();
      const used = new Set<string>();
      const files: Array<{ name: string; data: Uint8Array<ArrayBuffer> }> = [];
      const failed: string[] = [];
      for (let i = 0; i < list.length; i += 6) {
        const batch = await Promise.all(
          list.slice(i, i + 6).map(async (row) => {
            try {
              const url = urls.get(row.id);
              if (!url) throw new Error("photo");
              const blob = await fetchPhoto(url);
              return { row, data: new Uint8Array(await blob.arrayBuffer()) };
            } catch {
              failed.push(row.name);
              return null;
            }
          })
        );
        for (const item of batch) {
          if (!item) continue;
          const name = uniqueFileName(photoFileName(item.row.name, item.row.boothNumber), used);
          files.push({ name, data: item.data });
        }
        setDownloading(`${Math.min(i + 6, list.length)} of ${list.length}…`);
      }
      if (files.length) {
        saveBlob(new Blob(buildZip(files), { type: "application/zip" }), "member-photos.zip");
      }
      if (failed.length) {
        setError(`${failed.length} photo(s) could not be downloaded: ${failed.slice(0, 5).join(", ")}`);
      }
    } catch {
      setError("Could not download the photos. Please try again.");
    } finally {
      setDownloading("");
    }
  }

  const withPhoto = filtered.filter((r) => r.photoUrl);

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
        <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void downloadAll(withPhoto)}
          disabled={Boolean(downloading) || withPhoto.length === 0}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#0B3D36] bg-white px-4 text-sm font-semibold text-[#0B3D36] hover:bg-[#DDF2E6] disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          {downloading || `Download photos (${withPhoto.length})`}
        </button>
        <a
          href="/api/admin/join/export"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#0B3D36] px-4 text-sm font-semibold text-white hover:opacity-90"
        >
          <Download className="h-4 w-4" />
          Download CSV
        </a>
        </div>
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
              className="flex items-start gap-3 rounded-2xl border border-[#D3DED9] bg-white p-3"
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
              <div className="min-w-0 flex-1 text-sm">
                <div className="truncate font-semibold">{r.name}</div>
                <div className="text-[#0B5F36]">Booth {r.boothNumber}</div>
                <div className="text-[#55706A]">{r.whatsapp}</div>
                <div className="line-clamp-2 text-[#55706A]">{r.address}</div>
              </div>
              {r.photoUrl && (
                <button
                  type="button"
                  onClick={() => void downloadOne(r)}
                  aria-label={`Download photo of ${r.name}`}
                  title="Download photo"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D3DED9] text-[#0B3D36] hover:bg-[#DDF2E6]"
                >
                  <Download className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </AdminShell>
  );
}
