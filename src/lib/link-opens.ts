import { headers } from "next/headers";
import { getSupabaseAdmin } from "./supabase";
import { codeFromVoterSegment, isBotUserAgent } from "./voter-link";

const DEDUPE_SECONDS = 60;

/**
 * Records that a voter opened their personal link. Never throws: tracking
 * problems must not break the public page.
 */
export async function recordLinkOpen(campaignSlug: string, voterSegment: string) {
  try {
    const hdrs = await headers();
    if (isBotUserAgent(hdrs.get("user-agent"))) return;

    const code = codeFromVoterSegment(voterSegment);
    if (!code) return;

    const supabase = getSupabaseAdmin();
    const [{ data: campaign }, { data: recipient }] = await Promise.all([
      supabase.from("campaigns").select("id").eq("image_slug", campaignSlug).maybeSingle(),
      supabase.from("recipients").select("id").eq("link_code", code).maybeSingle(),
    ]);
    if (!campaign || !recipient) return;

    const since = new Date(Date.now() - DEDUPE_SECONDS * 1000).toISOString();
    const { data: recent } = await supabase
      .from("link_opens")
      .select("id")
      .eq("campaign_id", campaign.id)
      .eq("recipient_id", recipient.id)
      .gte("opened_at", since)
      .limit(1);
    if (recent && recent.length > 0) return;

    await supabase
      .from("link_opens")
      .insert({ campaign_id: campaign.id, recipient_id: recipient.id });
  } catch {
    console.error("[link-opens] could not record open");
  }
}
