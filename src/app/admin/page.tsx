import { redirect } from "next/navigation";
import { OverviewClient } from "@/components/admin/OverviewClient";
import { loadOverviewData } from "@/lib/admin-data";
import { isAdminAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }

  const { settings, overview } = await loadOverviewData();

  return (
    <OverviewClient
      appName={settings.app_name}
      initialDate={overview.date}
      initialData={overview}
    />
  );
}
