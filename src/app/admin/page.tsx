import { redirect } from "next/navigation";
import { OverviewClient } from "@/components/admin/OverviewClient";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import { getTodayIST } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const settings = await getAppSettings();
  const todayIST = getTodayIST();

  return <OverviewClient appName={settings.app_name} initialDate={todayIST} />;
}
