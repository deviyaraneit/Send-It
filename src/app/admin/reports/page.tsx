import { redirect } from "next/navigation";
import { ReportsClient } from "@/components/admin/ReportsClient";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const settings = await getAppSettings();
  return <ReportsClient appName={settings.app_name} />;
}
