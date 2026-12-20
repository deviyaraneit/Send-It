import { redirect } from "next/navigation";
import { MemberVotersClient } from "@/components/admin/MemberVotersClient";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AdminMemberVotersPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  const [{ id }, settings] = await Promise.all([params, getAppSettings()]);
  return <MemberVotersClient appName={settings.app_name} memberId={id} />;
}
