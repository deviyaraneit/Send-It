import { redirect } from "next/navigation";
import { ImportClient } from "@/components/admin/ImportClient";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AdminImportPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const settings = await getAppSettings();
  return <ImportClient appName={settings.app_name} />;
}
