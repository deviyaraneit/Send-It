import { headers } from "next/headers";
import type { MemberRecipientItem } from "@/components/member/MemberDashboardClient";
import { getPublicBaseUrl } from "./env";
import {
  buildMessage,
  buildWhatsAppLink,
} from "./message";
import { getAppSettings } from "./settings";
import { buildVoterLinkUrl } from "./voter-link";
import { fetchAllPaged, getSupabaseAdmin } from "./supabase";
import { formatDateIST, getTodayIST } from "./time";
import type { Campaign } from "./types";

export interface MemberRecord {
  id: string;
  name: string;
  token: string;
  email: string | null;
  active: boolean;
  boothName: string;
}

export async function loadMemberDashboardPayload(member: MemberRecord) {
  const supabase = getSupabaseAdmin();
  const todayIST = getTodayIST();

  const [settings, campaignRes] = await Promise.all([
    getAppSettings(),
    supabase
      .from("campaigns")
      .select("*")
      .eq("date", todayIST)
      .maybeSingle(),
  ]);

  const campaign = campaignRes.data as Campaign | null;

  if (!campaign) {
    return {
      appName: settings.app_name,
      todayLabel: formatDateIST(todayIST),
      campaign: null,
      items: [] as MemberRecipientItem[],
    };
  }

  const recipients = await fetchAllPaged<{
    id: string;
    name: string;
    phone: string;
    link_code: string;
  }>((from, to) =>
    supabase
      .from("recipients")
      .select("id, name, phone, link_code")
      .eq("member_id", member.id)
      .eq("opted_out", false)
      .not("phone", "is", null)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to)
  );

  const recipientIds = recipients.map((r) => r.id);
  const sentMap = new Map<string, string | null>();

  if (recipientIds.length > 0) {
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

  const items: MemberRecipientItem[] = recipients.map((r) => {
    const message = buildMessage(settings.message_template, {
      name: r.name,
      member: member.name,
      caption: campaign.caption,
      image_url: buildVoterLinkUrl(baseUrl, campaign.image_slug, r.name, r.link_code),
      stop_line: settings.stop_line,
    });

    return {
      id: r.id,
      name: r.name,
      waUrl: buildWhatsAppLink(r.phone, message),
      sentAt: sentMap.get(r.id) ?? null,
    };
  });

  return {
    appName: settings.app_name,
    todayLabel: formatDateIST(campaign.date),
    campaign,
    items,
  };
}
