"use client";

import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

export function MemberLoginClient({
  appName,
  nextPath,
  initialError,
}: {
  appName: string;
  nextPath: string;
  initialError?: string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError ?? "");

  async function handleGoogleLogin() {
    setError("");
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const safeNext = nextPath.startsWith("/m") ? nextPath : "/m";
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;

      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: {
            prompt: "select_account",
          },
        },
      });

      if (oauthErr) {
        setError(oauthErr.message);
        setLoading(false);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not start Google sign-in."
      );
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F1F5F3] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm rounded-3xl border border-[#D3DED9] bg-white p-8 text-center">
        <div className="inline-flex items-center justify-center rounded-full bg-[#DDF2E6] px-4 py-1.5 text-sm font-semibold text-[#0B5F36] mb-4">
          {appName}
        </div>
        <h1 className="text-2xl font-bold text-[#0E2A26] mb-2">
          Member Sign In
        </h1>
        <p className="text-sm text-[#55706A] mb-7">
          Sign in with your pre-registered Google account to view today&apos;s
          outreach list.
        </p>

        {error && (
          <div className="mb-5 rounded-2xl bg-[#FDF3E3] px-4 py-3 text-sm font-medium text-[#8A5200]">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={() => void handleGoogleLogin()}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-3 rounded-full border border-[#D3DED9] bg-[#0B3D36] px-6 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#FFFFFF"
              d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
            />
          </svg>
          <span>{loading ? "Redirecting to Google..." : "Continue with Google"}</span>
        </button>
      </div>
    </main>
  );
}
