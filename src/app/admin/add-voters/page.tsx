import { redirect } from "next/navigation";
import { AddVotersClient } from "@/components/admin/AddVotersClient";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AdminAddVotersPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  const settings = await getAppSettings();
  return <AddVotersClient appName={settings.app_name} />;
}
