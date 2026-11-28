import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CampaignsClient } from "@/components/admin/CampaignsClient";
import { loadCampaignsData } from "@/lib/admin-data";
import { isAdminAuthenticated } from "@/lib/auth";
import { getPublicBaseUrl } from "@/lib/env";
import { getAppSettings } from "@/lib/settings";
import { getTodayIST } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminCampaignsPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
  const proto = hdrs.get("x-forwarded-proto") || "https";
  const baseUrl = getPublicBaseUrl(host ? `${proto}://${host}` : undefined);

  const [settings, initialCampaigns] = await Promise.all([
    getAppSettings(),
    loadCampaignsData(baseUrl),
  ]);

  return (
    <CampaignsClient
      settings={settings}
      todayIST={getTodayIST()}
      baseUrl={baseUrl}
      initialCampaigns={initialCampaigns}
    />
  );
}
