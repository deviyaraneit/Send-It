import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LocalGreeting } from "@/components/member/LocalGreeting";
import { MemberAccessNotice } from "@/components/member/MemberAccessNotice";
import { MemberDashboardClient } from "@/components/member/MemberDashboardClient";
import { SignOutButton } from "@/components/member/SignOutButton";
import { loadMemberDashboardPayload } from "@/lib/member-dashboard";
import { getSessionMemberIds } from "@/lib/member-session";
import { getSupabaseAdmin } from "@/lib/supabase";
import { SHOW_VOTER_FORM_BUTTON } from "@/lib/voter-check";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Outreach List",
  robots: { index: false, follow: false },
};

type MemberRow = {
  id: string;
  name: string;
  token: string;
  email: string | null;
  active: boolean;
  booths: { name: string } | { name: string }[] | null;
};

function boothNameOf(m: MemberRow): string {
  const b = Array.isArray(m.booths) ? m.booths[0] : m.booths;
  return b?.name ?? "";
}

export default async function MemberHomePage() {
  const memberIds = await getSessionMemberIds();
  if (memberIds.length === 0) {
    redirect("/m/login?next=/m");
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("members")
    .select("id, name, token, email, active, booths(name)")
    .in("id", memberIds)
    .eq("active", true);

  const members = (data ?? []) as unknown as MemberRow[];

  if (error || members.length === 0) {
    return (
      <MemberAccessNotice
        title="Access not authorized"
        message="Your account is not active. Ask your coordinator for help, or sign in again."
      />
    );
  }

  // Same person covering more than one booth: let them pick a list
  if (members.length > 1) {
    return (
      <main className="min-h-screen bg-[#F1F5F3] px-4 py-10">
        <div className="mx-auto max-w-md rounded-3xl border border-[#D3DED9] bg-white p-6">
          <h1 className="mb-1 text-xl font-bold text-[#0E2A26]">Choose your list</h1>
          <p className="mb-5 text-sm text-[#55706A]">
            You are assigned to more than one booth.
          </p>
          <div className="space-y-3">
            {members.map((m) => (
              <Link
                key={m.id}
                href={`/m/${m.token}`}
                className="block rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] px-4 py-3 font-semibold text-[#0B3D36]"
              >
                {boothNameOf(m) || m.name}
              </Link>
            ))}
          </div>
        </div>
      </main>
    );
  }

  const member = members[0];
  const boothName = boothNameOf(member);

  const payload = await loadMemberDashboardPayload({
    id: member.id,
    name: member.name,
    token: member.token,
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
                href={`/m/${member.token}/voters`}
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
      token={member.token}
      memberName={member.name}
      boothName={boothName}
      campaignId={payload.campaign.id}
      campaignDateLabel={payload.todayLabel}
      initialItems={payload.items}
    />
  );
}
