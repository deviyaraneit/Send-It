import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SettingsClient } from "@/components/admin/SettingsClient";
import { isAdminAuthenticated } from "@/lib/auth";
import { getPublicBaseUrl } from "@/lib/env";
import { getAppSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const [settings, hdrs] = await Promise.all([getAppSettings(), headers()]);
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
  const proto = hdrs.get("x-forwarded-proto") || "https";
  const baseUrl = getPublicBaseUrl(host ? `${proto}://${host}` : undefined);

  return <SettingsClient initialSettings={settings} baseUrl={baseUrl} />;
}
