import { redirect } from "next/navigation";
import { MembersClient } from "@/components/admin/MembersClient";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AdminMembersPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const settings = await getAppSettings();
  return <MembersClient appName={settings.app_name} />;
}
