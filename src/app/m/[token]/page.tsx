import type { Metadata } from "next";
import { headers } from "next/headers";
import { LocalGreeting } from "@/components/member/LocalGreeting";
import {
  MemberDashboardClient,
  type MemberRecipientItem,
} from "@/components/member/MemberDashboardClient";
import { getPublicBaseUrl } from "@/lib/env";
import {
  buildImagePageUrl,
  buildMessage,
  buildWhatsAppLink,
} from "@/lib/message";
import { getAppSettings } from "@/lib/settings";
import { fetchAllPaged, getSupabaseAdmin } from "@/lib/supabase";
import { formatDateIST, getTodayIST } from "@/lib/time";
import type { Campaign } from "@/lib/types";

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

  const supabase = getSupabaseAdmin();

  const { data: member, error: memberErr } = await supabase
    .from("members")
    .select("id, name, active, booth_id, booths(name)")
    .eq("token", token)
    .maybeSingle();

  if (memberErr || !member || !member.active) {
    return <LinkNotFound />;
  }

  const todayIST = getTodayIST();
  const [settings, campaignRes] = await Promise.all([
    getAppSettings(),
    supabase
      .from("campaigns")
      .select("*")
      .eq("date", todayIST)
      .maybeSingle(),
  ]);

  const boothObj = Array.isArray(member.booths)
    ? member.booths[0]
    : (member.booths as { name: string } | null);
  const boothName = boothObj?.name ?? "";

  const campaign = campaignRes.data as Campaign | null;

  if (!campaign) {
    return (
      <main className="min-h-screen bg-[#F1F5F3]">
        <header className="bg-[#0B3D36] text-white px-4 pt-6 pb-7">
          <div className="mx-auto max-w-lg">
            <div className="flex items-center justify-between text-sm text-[#8FE3B5] font-semibold mb-2">
              <span>{settings.app_name}</span>
              <span>{formatDateIST(todayIST)}</span>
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
          </div>
        </div>
      </main>
    );
  }

  // Fetch active, non-opted-out recipients for this member
  const recipients = await fetchAllPaged<{
    id: string;
    name: string;
    phone: string;
  }>((from, to) =>
    supabase
      .from("recipients")
      .select("id, name, phone")
      .eq("member_id", member.id)
      .eq("opted_out", false)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to)
  );

  const recipientIds = recipients.map((r) => r.id);
  const sentMap = new Map<string, string | null>();

  if (recipientIds.length > 0) {
    // Query in chunks of 500 in case a member ever has >500 recipients
    for (let i = 0; i < recipientIds.length; i += 500) {
      const chunk = recipientIds.slice(i, i + 500);
      const { data: sends } = await supabase
        .from("sends")
        .select("recipient_id, sent_at")
        .eq("campaign_id", campaign.id)
        .in("recipient_id", chunk);

      for (const s of sends ?? []) {
        sentMap.set(s.recipient_id, s.sent_at);
      }
    }
  }

  const hdrs = await headers();
  const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
  const proto = hdrs.get("x-forwarded-proto") || "https";
  const fallbackOrigin = host ? `${proto}://${host}` : undefined;
  const baseUrl = getPublicBaseUrl(fallbackOrigin);
  const imageUrl = buildImagePageUrl(baseUrl, campaign.image_slug);

  const initialItems: MemberRecipientItem[] = recipients.map((r) => {
    const message = buildMessage(settings.message_template, {
      name: r.name,
      member: member.name,
      caption: campaign.caption,
      image_url: imageUrl,
      stop_line: settings.stop_line,
    });

    return {
      id: r.id,
      name: r.name,
      waUrl: buildWhatsAppLink(r.phone, message),
      sentAt: sentMap.get(r.id) ?? null,
    };
  });

  return (
    <MemberDashboardClient
      appName={settings.app_name}
      token={token}
      memberName={member.name}
      boothName={boothName}
      campaignId={campaign.id}
      campaignDateLabel={formatDateIST(campaign.date)}
      initialItems={initialItems}
    />
  );
}
