import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LocalGreeting } from "@/components/member/LocalGreeting";
import { MemberAccessNotice } from "@/components/member/MemberAccessNotice";
import { MemberDashboardClient } from "@/components/member/MemberDashboardClient";
import { SignOutButton } from "@/components/member/SignOutButton";
import { loadMemberDashboardPayload } from "@/lib/member-dashboard";
import { getSupabaseAdmin } from "@/lib/supabase";
import { SHOW_VOTER_FORM_BUTTON } from "@/lib/voter-check";
import { getSessionMemberIds } from "@/lib/member-session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Outreach List",
  robots: { index: false, follow: false },
};

function LinkNotFound() {
  return (
    <main className="min-h-screen bg-[#F1F5F3] flex items-center justify-center px-5 py-12">
      <div className="w-full max-w-sm rounded-3xl border border-[#D3DED9] bg-white p-8 text-center">
        <h1 className="text-xl font-bold text-[#0E2A26] mb-2">Link not found</h1>
        <p className="text-[#55706A]">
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
      <main className="min-h-screen bg-[#F1F5F3]">
        <header className="bg-[#0B3D36] text-white px-4 pt-6 pb-7">
          <div className="mx-auto max-w-lg">
            <div className="flex items-center justify-between text-sm text-[#8FE3B5] font-semibold mb-2">
              <span>{payload.appName}</span>
              <span className="flex items-center gap-2">
                {payload.todayLabel}
                <SignOutButton />
              </span>
            </div>
            <LocalGreeting memberName={member.name} />
            <p className="text-sm text-white/75 mt-1">{boothName}</p>
          </div>
        </header>

        <div className="mx-auto max-w-lg px-4 pt-8">
          <div className="rounded-3xl border border-[#D3DED9] bg-white p-8 text-center">
            <h2 className="text-xl font-bold text-[#0E2A26] mb-2">
              No message today. Check back tomorrow.
            </h2>
            <p className="text-[#55706A]">
              When today&apos;s message is published, your list will appear here automatically.
            </p>
            {SHOW_VOTER_FORM_BUTTON && (
              <Link
                href={`/m/${token}/voters`}
                className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#0B3D36] px-6 text-base font-semibold text-white"
              >
                My voters form
              </Link>
            )}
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
