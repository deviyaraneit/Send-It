import { redirect } from "next/navigation";
import { OptOutsClient } from "@/components/admin/OptOutsClient";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AdminOptOutsPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const settings = await getAppSettings();
  return <OptOutsClient appName={settings.app_name} />;
}
