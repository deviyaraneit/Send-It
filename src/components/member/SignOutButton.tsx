"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";

/** For the dark green header and the "Completed" screen. */
export function SignOutButton() {
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    await fetch("/api/m/logout", { method: "POST" });
    window.location.href = "/m/login";
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void signOut()}
      className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-white/90 hover:bg-white/10 disabled:opacity-60"
    >
      <LogOut className="h-3.5 w-3.5" />
      <span>{busy ? "Signing out…" : "Sign out"}</span>
    </button>
  );
}
