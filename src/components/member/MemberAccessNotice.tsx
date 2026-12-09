"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";

export function MemberAccessNotice({
  title,
  message,
  nextPath = "/m",
}: {
  title: string;
  message: string;
  nextPath?: string;
}) {
  const [busy, setBusy] = useState(false);

  async function handleSignOut() {
    setBusy(true);
    await fetch("/api/m/logout", { method: "POST" });
    window.location.href = `/m/login?next=${encodeURIComponent(nextPath)}`;
  }

  return (
    <main className="min-h-screen bg-[#FAF7F5] flex items-center justify-center px-5 py-12">
      <div className="w-full max-w-md rounded-3xl border border-[#E8DDD6] bg-white p-8 text-center">
        <h1 className="text-xl font-bold text-[#1F140E] mb-2">{title}</h1>
        <p className="text-sm text-[#6B5A50] mb-6">{message}</p>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSignOut()}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#7C2D12] px-6 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          <LogOut className="h-4 w-4" />
          <span>{busy ? "Signing out..." : "Sign out & sign in again"}</span>
        </button>
      </div>
    </main>
  );
}
