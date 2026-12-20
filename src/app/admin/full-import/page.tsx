import { redirect } from "next/navigation";
import { FullImportClient } from "@/components/admin/FullImportClient";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AdminFullImportPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  const settings = await getAppSettings();
  return <FullImportClient appName={settings.app_name} />;
}
