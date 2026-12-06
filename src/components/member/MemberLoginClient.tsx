"use client";

import { useState, type FormEvent } from "react";

export function MemberLoginClient({
  appName,
  nextPath,
}: {
  appName: string;
  nextPath: string;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/m/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not sign in.");
        setLoading(false);
        return;
      }
      window.location.href = nextPath;
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F1F5F3] flex items-center justify-center px-4 py-12">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-sm rounded-3xl border border-[#D3DED9] bg-white p-8"
      >
        <div className="text-center">
          <div className="inline-flex items-center justify-center rounded-full bg-[#DDF2E6] px-4 py-1.5 text-sm font-semibold text-[#0B5F36] mb-4">
            {appName}
          </div>
          <h1 className="text-2xl font-bold text-[#0E2A26] mb-2">Member Sign In</h1>
          <p className="text-sm text-[#55706A] mb-6">
            Username is your first and last name together (for example
            kishanrevankar). Password is your contact number.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-2xl bg-[#FDF3E3] px-4 py-3 text-sm font-medium text-[#8A5200]">
            {error}
          </div>
        )}

        <label className="mb-1 block text-sm font-semibold text-[#0E2A26]" htmlFor="username">
          Username
        </label>
        <input
          id="username"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          required
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="mb-4 min-h-[48px] w-full rounded-2xl border border-[#D3DED9] px-4 text-base outline-none focus:border-[#0B3D36]"
        />

        <label className="mb-1 block text-sm font-semibold text-[#0E2A26]" htmlFor="password">
          Password (contact number)
        </label>
        <input
          id="password"
          type="tel"
          inputMode="numeric"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mb-6 min-h-[48px] w-full rounded-2xl border border-[#D3DED9] px-4 text-base outline-none focus:border-[#0B3D36]"
        />

        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#0B3D36] px-6 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </main>
  );
}
