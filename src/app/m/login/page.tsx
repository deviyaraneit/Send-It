import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MemberLoginClient } from "@/components/member/MemberLoginClient";
import { getSessionMemberIds } from "@/lib/member-session";
import { getAppSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Member Sign In",
  robots: { index: false, follow: false },
};

export default async function MemberLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const [params, settings, memberIds] = await Promise.all([
    searchParams,
    getAppSettings(),
    getSessionMemberIds(),
  ]);

  const nextPath =
    params.next && params.next.startsWith("/m") && !params.next.startsWith("//")
      ? params.next
      : "/m";

  if (memberIds.length > 0) {
    redirect(nextPath);
  }

  return <MemberLoginClient appName={settings.app_name} nextPath={nextPath} />;
}
