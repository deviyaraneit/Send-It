import { redirect } from "next/navigation";
import { VoterFormAdmin } from "@/components/admin/VoterFormAdmin";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default async function AdminVoterFormPage() {
  if (!(await isAdminAuthenticated())) {
    redirect("/admin/login");
  }
  const supabase = getSupabaseAdmin();
  const checks = () => supabase.from("voter_checks").select("recipient_id", { count: "exact", head: true });
  const [settings, voters, checked, inBooth, outside, met, feedback] = await Promise.all([
    getAppSettings(),
    supabase.from("recipients").select("id", { count: "exact", head: true }).eq("opted_out", false),
    checks(),
    checks().eq("from_my_booth", true),
    checks().eq("from_my_booth", false),
    checks().eq("from_my_booth", true).eq("met", true),
    checks().eq("from_my_booth", true).eq("met", true).neq("feedback", ""),
  ]);

  return (
    <VoterFormAdmin
      appName={settings.app_name}
      totals={[
        ["Voters on members' lists", voters.count ?? 0],
        ["Voters with an answer", checked.count ?? 0],
        ["From the member's booth", inBooth.count ?? 0],
        ["Not from the member's booth", outside.count ?? 0],
        ["Met personally", met.count ?? 0],
        ["With written feedback", feedback.count ?? 0],
      ]}
    />
  );
}
