import { redirect } from "next/navigation";
import { OptOutsClient } from "@/components/admin/OptOutsClient";
import { loadOptOutsData } from "@/lib/admin-data";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AdminOptOutsPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const [settings, initialData] = await Promise.all([
    getAppSettings(),
    loadOptOutsData(""),
  ]);

  return (
    <OptOutsClient
      appName={settings.app_name}
      initialOptedOut={initialData.optedOut}
    />
  );
}
