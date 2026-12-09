import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LocalGreeting } from "@/components/member/LocalGreeting";
import { MemberAccessNotice } from "@/components/member/MemberAccessNotice";
import { MemberDashboardClient } from "@/components/member/MemberDashboardClient";
import { loadMemberDashboardPayload } from "@/lib/member-dashboard";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getSessionMemberIds } from "@/lib/member-session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Outreach List",
  robots: { index: false, follow: false },
};

function LinkNotFound() {
  return (
    <main className="min-h-screen bg-[#FAF7F5] flex items-center justify-center px-5 py-12">
      <div className="w-full max-w-sm rounded-3xl border border-[#E8DDD6] bg-white p-8 text-center">
        <h1 className="text-xl font-bold text-[#1F140E] mb-2">Link not found</h1>
        <p className="text-[#6B5A50]">
          Please check your personal link or ask your coordinator for a new one.
        </p>
      </div>
    </main>
  );
}

export default async function MemberPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  if (!token || token.length < 24) {
    return <LinkNotFound />;
  }

  const sessionIds = await getSessionMemberIds();
  if (sessionIds.length === 0) {
    redirect(`/m/login?next=${encodeURIComponent(`/m/${token}`)}`);
  }

  const supabase = getSupabaseAdmin();

  const { data: member, error: memberErr } = await supabase
    .from("members")
    .select("id, name, email, active, booth_id, booths(name)")
    .eq("token", token)
    .maybeSingle();

  if (memberErr || !member || !member.active) {
    return <LinkNotFound />;
  }

  if (!sessionIds.includes(member.id)) {
    return (
      <MemberAccessNotice
        title="Access not authorized"
        message="This list belongs to a different member. Sign out and sign in with your own username and contact number."
        nextPath={`/m/${token}`}
      />
    );
  }

  const boothObj = Array.isArray(member.booths)
    ? member.booths[0]
    : (member.booths as { name: string } | null);
  const boothName = boothObj?.name ?? "";

  const payload = await loadMemberDashboardPayload({
    id: member.id,
    name: member.name,
    token,
    email: member.email,
    active: member.active,
    boothName,
  });

  if (!payload.campaign) {
    return (
      <main className="min-h-screen bg-[#FAF7F5]">
        <header className="bg-[#7C2D12] text-white px-4 pt-6 pb-7">
          <div className="mx-auto max-w-lg">
            <div className="flex items-center justify-between text-sm text-[#FDBA74] font-semibold mb-2">
              <span>{payload.appName}</span>
              <span>{payload.todayLabel}</span>
            </div>
            <LocalGreeting memberName={member.name} />
            <p className="text-sm text-white/75 mt-1">{boothName}</p>
          </div>
        </header>

        <div className="mx-auto max-w-lg px-4 pt-8">
          <div className="rounded-3xl border border-[#E8DDD6] bg-white p-8 text-center">
            <h2 className="text-xl font-bold text-[#1F140E] mb-2">
              No message today. Check back tomorrow.
            </h2>
            <p className="text-[#6B5A50]">
              When today&apos;s message is published, your list will appear here automatically.
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <MemberDashboardClient
      appName={payload.appName}
      token={token}
      memberName={member.name}
      boothName={boothName}
      campaignId={payload.campaign.id}
      campaignDateLabel={payload.todayLabel}
      initialItems={payload.items}
    />
  );
}
