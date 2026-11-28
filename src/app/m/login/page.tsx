import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MemberLoginClient } from "@/components/member/MemberLoginClient";
import { getAppSettings } from "@/lib/settings";
import { getAuthenticatedMemberEmail } from "@/lib/supabase-server-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Member Sign In",
  robots: { index: false, follow: false },
};

export default async function MemberLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const [params, settings, email] = await Promise.all([
    searchParams,
    getAppSettings(),
    getAuthenticatedMemberEmail(),
  ]);

  const nextPath =
    params.next && params.next.startsWith("/m") && !params.next.startsWith("//")
      ? params.next
      : "/m";

  if (email && !params.error) {
    redirect(nextPath);
  }

  const initialError =
    params.error === "auth_failed"
      ? "Google sign-in could not be completed. Please try again."
      : undefined;

  return (
    <MemberLoginClient
      appName={settings.app_name}
      nextPath={nextPath}
      initialError={initialError}
    />
  );
}
