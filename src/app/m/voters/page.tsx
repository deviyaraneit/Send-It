import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MemberAccessNotice } from "@/components/member/MemberAccessNotice";
import { getSessionMemberIds } from "@/lib/member-session";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Voter Form",
  robots: { index: false, follow: false },
};

/** One link for everyone: sign in, then land on your own voter form. */
export default async function VoterFormHomePage() {
  const memberIds = await getSessionMemberIds();
  if (memberIds.length === 0) {
    redirect("/m/login?next=/m/voters");
  }

  const { data, error } = await getSupabaseAdmin()
    .from("members")
    .select("id, name, token, booths(name)")
    .in("id", memberIds)
    .eq("active", true);

  const members = (data ?? []) as unknown as Array<{
    id: string;
    name: string;
    token: string;
    booths: { name: string } | { name: string }[] | null;
  }>;

  if (error || members.length === 0) {
    return (
      <MemberAccessNotice
        title="Access not authorized"
        message="Your account is not active. Ask your coordinator for help, or sign in again."
        nextPath="/m/voters"
      />
    );
  }

  if (members.length === 1) {
    redirect(`/m/${members[0].token}/voters`);
  }

  // Same person covering more than one booth: let them pick a list
  return (
    <main className="min-h-screen bg-[#F1F5F3] px-4 py-10">
      <div className="mx-auto max-w-md rounded-3xl border border-[#D3DED9] bg-white p-6">
        <h1 className="mb-1 text-xl font-bold text-[#0E2A26]">Choose your list</h1>
        <p className="mb-5 text-sm text-[#55706A]">You are assigned to more than one booth.</p>
        <div className="space-y-3">
          {members.map((m) => (
            <Link
              key={m.id}
              href={`/m/${m.token}/voters`}
              className="block rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] px-4 py-3 font-semibold text-[#0B3D36]"
            >
              {(Array.isArray(m.booths) ? m.booths[0]?.name : m.booths?.name) || m.name}
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
