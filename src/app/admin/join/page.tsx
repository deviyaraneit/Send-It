import { redirect } from "next/navigation";
import { JoinSubmissionsClient } from "@/components/admin/JoinSubmissionsClient";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AdminJoinPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  const settings = await getAppSettings();
  return <JoinSubmissionsClient appName={settings.app_name} />;
}
