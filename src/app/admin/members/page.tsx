import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { MembersClient } from "@/components/admin/MembersClient";
import { loadMembersDirectoryData } from "@/lib/admin-data";
import { isAdminAuthenticated } from "@/lib/auth";
import { getPublicBaseUrl } from "@/lib/env";
import { getAppSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AdminMembersPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
  const proto = hdrs.get("x-forwarded-proto") || "https";
  const baseUrl = getPublicBaseUrl(host ? `${proto}://${host}` : undefined);

  const [settings, initialMembers] = await Promise.all([
    getAppSettings(),
    loadMembersDirectoryData(baseUrl),
  ]);

  return (
    <MembersClient appName={settings.app_name} initialMembers={initialMembers} />
  );
}
