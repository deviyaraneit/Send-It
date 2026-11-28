"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";

export function MemberAccessNotice({
  title,
  message,
  signedInEmail,
  nextPath = "/m",
}: {
  title: string;
  message: string;
  signedInEmail: string;
  nextPath?: string;
}) {
  const [busy, setBusy] = useState(false);

  async function handleSignOut() {
    setBusy(true);
    await fetch("/api/m/logout", { method: "POST" });
    window.location.href = `/m/login?next=${encodeURIComponent(nextPath)}`;
  }

  return (
    <main className="min-h-screen bg-[#F1F5F3] flex items-center justify-center px-5 py-12">
      <div className="w-full max-w-md rounded-3xl border border-[#D3DED9] bg-white p-8 text-center">
        <h1 className="text-xl font-bold text-[#0E2A26] mb-2">{title}</h1>
        <p className="text-sm text-[#55706A] mb-4">{message}</p>
        <p className="mb-6 rounded-2xl bg-[#F8FAF9] border border-[#D3DED9] px-4 py-2.5 text-sm font-medium text-[#0E2A26]">
          Signed in as <strong>{signedInEmail}</strong>
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSignOut()}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#0B3D36] px-6 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          <LogOut className="h-4 w-4" />
          <span>{busy ? "Signing out..." : "Sign out & try another account"}</span>
        </button>
      </div>
    </main>
  );
}
