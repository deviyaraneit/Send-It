import { redirect } from "next/navigation";
import { MainDatabaseClient } from "@/components/admin/MainDatabaseClient";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AdminMainDatabasePage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  const settings = await getAppSettings();
  return <MainDatabaseClient appName={settings.app_name} />;
}
