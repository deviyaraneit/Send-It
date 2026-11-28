import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CampaignsClient } from "@/components/admin/CampaignsClient";
import { isAdminAuthenticated } from "@/lib/auth";
import { getPublicBaseUrl } from "@/lib/env";
import { getAppSettings } from "@/lib/settings";
import { getTodayIST } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminCampaignsPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const [settings, hdrs] = await Promise.all([getAppSettings(), headers()]);
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
  const proto = hdrs.get("x-forwarded-proto") || "https";
  const baseUrl = getPublicBaseUrl(host ? `${proto}://${host}` : undefined);

  return (
    <CampaignsClient
      settings={settings}
      todayIST={getTodayIST()}
      baseUrl={baseUrl}
    />
  );
}
