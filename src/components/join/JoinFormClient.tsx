"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";

const BOOTHS = Array.from({ length: 61 }, (_, i) => i + 1);
const MAX_PICK_BYTES = 30 * 1024 * 1024; // what we let a member pick; it is shrunk before upload
const MAX_SIDE = 1000;
const TARGET_BYTES = 350 * 1024;

async function loadBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // fall through to <img>
    }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("decode"));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Shrinks any photo to a JPEG of at most ~350 KB before it is uploaded. */
async function compressPhoto(file: File): Promise<Blob> {
  const bitmap = await loadBitmap(file);
  const w = bitmap.width;
  const h = bitmap.height;
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if ("close" in bitmap) bitmap.close();

  let blob: Blob | null = null;
  for (const quality of [0.85, 0.75, 0.65, 0.55, 0.45]) {
    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    if (blob && blob.size <= TARGET_BYTES) break;
  }
  if (!blob) throw new Error("encode");
  return blob;
}

const inputClass =
  "min-h-[48px] w-full rounded-2xl border border-[#D3DED9] bg-white px-4 text-base outline-none focus:border-[#0B3D36]";
const labelClass = "mb-1 block text-sm font-semibold text-[#0E2A26]";

export function JoinFormClient() {
  const [name, setName] = useState("");
  const [booth, setBooth] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [address, setAddress] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<"new" | "updated" | null>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  async function handlePhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    if (file.size > MAX_PICK_BYTES) {
      setError("That photo is too large. Please choose a photo under 30 MB.");
      return;
    }
    setPhotoBusy(true);
    try {
      const blob = await compressPhoto(file);
      setPhoto(blob);
      setPreview(URL.createObjectURL(blob));
    } catch {
      setPhoto(null);
      setPreview("");
      setError("We could not read that photo. Please try another one.");
    } finally {
      setPhotoBusy(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!photo) {
      setError("Please add your photo.");
      return;
    }
    setLoading(true);
    try {
      const body = new FormData();
      body.set("name", name);
      body.set("booth", booth);
      body.set("whatsapp", whatsapp);
      body.set("address", address);
      body.set("photo", photo, "photo.jpg");
      const res = await fetch("/api/join", { method: "POST", body });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        updated?: boolean;
      };
      if (!res.ok) {
        setError(data.error ?? "Could not submit. Please try again.");
        setLoading(false);
        return;
      }
      setDone(data.updated ? "updated" : "new");
    } catch {
      setError("Network error. Please check your connection and try again.");
      setLoading(false);
    }
  }

  if (done) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F1F5F3] px-4 py-12">
        <div className="w-full max-w-sm rounded-3xl border border-[#D3DED9] bg-white p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#DDF2E6] text-2xl text-[#0B5F36]">
            ✓
          </div>
          <h1 className="mb-2 text-2xl font-bold text-[#0E2A26]">Thank you!</h1>
          <p className="text-sm text-[#55706A]">
            {done === "updated"
              ? "Your details have been updated."
              : "Your details have been received."}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F1F5F3] px-4 py-10">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md rounded-3xl border border-[#D3DED9] bg-white p-6 sm:p-8"
      >
        <div className="mb-6 text-center">
          <div className="mb-3 inline-flex items-center rounded-full bg-[#DDF2E6] px-4 py-1.5 text-sm font-semibold text-[#0B5F36]">
            Booth Committee
          </div>
          <h1 className="mb-1 text-2xl font-bold text-[#0E2A26]">Member Details</h1>
          <p className="text-sm text-[#55706A]">
            Please fill in your details. It takes about a minute.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-2xl bg-[#FDF3E3] px-4 py-3 text-sm font-medium text-[#8A5200]"
          >
            {error}
          </div>
        )}

        <label className={labelClass} htmlFor="name">Full name</label>
        <input
          id="name"
          type="text"
          autoComplete="name"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={`${inputClass} mb-4`}
        />

        <label className={labelClass} htmlFor="booth">Booth number</label>
        <select
          id="booth"
          required
          value={booth}
          onChange={(e) => setBooth(e.target.value)}
          className={`${inputClass} mb-4`}
        >
          <option value="">Select your booth</option>
          {BOOTHS.map((n) => (
            <option key={n} value={n}>
              Booth {n}
            </option>
          ))}
        </select>

        <label className={labelClass} htmlFor="whatsapp">WhatsApp number</label>
        <input
          id="whatsapp"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          required
          placeholder="10-digit number"
          maxLength={14}
          value={whatsapp}
          onChange={(e) => setWhatsapp(e.target.value)}
          className={`${inputClass} mb-4`}
        />

        <label className={labelClass} htmlFor="address">Address</label>
        <textarea
          id="address"
          required
          rows={3}
          maxLength={300}
          autoComplete="street-address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className={`${inputClass} mb-4 py-3`}
        />

        <span className={labelClass}>Your photo</span>
        <div className="mb-2 flex items-center gap-4">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[#D3DED9] bg-[#F1F5F3] text-xs text-[#55706A]">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Your photo" className="h-full w-full object-cover" />
            ) : photoBusy ? (
              "Preparing…"
            ) : (
              "No photo"
            )}
          </div>
          <label className="inline-flex min-h-[44px] cursor-pointer items-center rounded-full border border-[#0B3D36] px-5 text-sm font-semibold text-[#0B3D36] hover:bg-[#F1F5F3]">
            {preview ? "Change photo" : "Take or choose photo"}
            <input
              type="file"
              accept="image/*"
              onChange={(e) => void handlePhoto(e)}
              className="sr-only"
            />
          </label>
        </div>
        <p className="mb-5 text-xs text-[#55706A]">
          Any photo size is fine. It is made smaller automatically.
        </p>

        <p className="mb-5 text-xs text-[#55706A]">
          By submitting, you agree that these details may be used by the booth
          committee for party communication and coordination.
        </p>

        <button
          type="submit"
          disabled={loading || photoBusy}
          className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#0B3D36] px-6 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {loading ? "Submitting..." : "Submit"}
        </button>
      </form>
    </main>
  );
}
