"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };

      if (!res.ok) {
        setError(data.error || "Login failed.");
        return;
      }

      router.push("/admin");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F1F5F3] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm rounded-3xl border border-[#D3DED9] bg-white p-8">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#0B3D36] text-[#8FE3B5]">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="text-center text-2xl font-bold text-[#0E2A26] mb-1">
          Admin Login
        </h1>
        <p className="text-center text-sm text-[#55706A] mb-6">
          Enter the coordinator password to continue.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="admin-password"
              className="block text-sm font-semibold text-[#0E2A26] mb-1.5"
            >
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin password"
              className="w-full min-h-[48px] rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] px-4 text-base text-[#0E2A26] focus:border-[#0B3D36] focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[#FDF3E3] px-3.5 py-2.5 text-sm font-medium text-[#8A5200]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="min-h-[48px] w-full rounded-full bg-[#0B3D36] px-6 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </main>
  );
}
