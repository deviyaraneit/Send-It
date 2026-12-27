import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MemberAccessNotice } from "@/components/member/MemberAccessNotice";
import { VoterFormClient } from "@/components/member/VoterFormClient";
import { getSessionMemberIds } from "@/lib/member-session";
import { getSettingsAndMember } from "@/lib/member-voters";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Voter Form",
  robots: { index: false, follow: false },
};

export default async function MemberVotersPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const path = `/m/${token}/voters`;

  const sessionIds = await getSessionMemberIds();
  if (sessionIds.length === 0) {
    redirect(`/m/login?next=${encodeURIComponent(path)}`);
  }

  const found = await getSettingsAndMember(token);
  if (!found || !sessionIds.includes(found.member.id)) {
    return (
      <MemberAccessNotice
        title="Access not authorized"
        message="This list belongs to a different member. Sign out and sign in with your own username and contact number."
        nextPath={path}
      />
    );
  }

  return (
    <VoterFormClient
      appName={found.appName}
      token={token}
      memberName={found.member.name}
      boothName={found.member.boothName}
      voters={found.voters}
    />
  );
}
