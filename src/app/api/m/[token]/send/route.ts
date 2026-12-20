import { NextResponse } from "next/server";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getSessionMemberIds } from "@/lib/member-session";
import { getTodayIST } from "@/lib/time";

interface SendRequestBody {
  recipientId?: string;
  campaignId?: string;
  action?: "sent" | "undone";
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    if (!token || token.length < 24) {
      return NextResponse.json({ error: "Link not found" }, { status: 404 });
    }

    const ip = getClientIp(request);
    const rate = await enforceRateLimit("member-send", `${token}:${ip}`, 200, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a moment and retry." },
        { status: 429 }
      );
    }

    let body: SendRequestBody;
    try {
      body = (await request.json()) as SendRequestBody;
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const { recipientId, campaignId, action } = body;
    if (
      !recipientId ||
      !campaignId ||
      (action !== "sent" && action !== "undone")
    ) {
      return NextResponse.json(
        { error: "Missing or invalid recipientId, campaignId, or action" },
        { status: 400 }
      );
    }

    const sessionIds = await getSessionMemberIds();
    if (sessionIds.length === 0) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();

    // 1. Verify active member owns token and is the signed-in member
    const { data: member, error: memberErr } = await supabase
      .from("members")
      .select("id, active")
      .eq("token", token)
      .maybeSingle();

    if (memberErr || !member || !member.active) {
      return NextResponse.json({ error: "Link not found" }, { status: 404 });
    }

    if (!sessionIds.includes(member.id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // 2. Verify campaign is today's campaign (past days cannot be completed)
    const todayIST = getTodayIST();
    const { data: campaign, error: campErr } = await supabase
      .from("campaigns")
      .select("id, date")
      .eq("id", campaignId)
      .maybeSingle();

    if (campErr || !campaign) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    if (campaign.date !== todayIST) {
      return NextResponse.json(
        { error: "Past or future campaigns cannot be modified." },
        { status: 400 }
      );
    }

    // 3. Verify recipient belongs to this member and is not opted out
    const { data: recipient, error: recErr } = await supabase
      .from("recipients")
      .select("id, member_id, opted_out, phone")
      .eq("id", recipientId)
      .eq("member_id", member.id)
      .maybeSingle();

    if (recErr || !recipient) {
      return NextResponse.json({ error: "Recipient not found" }, { status: 404 });
    }

    if (!recipient.phone) {
      return NextResponse.json({ error: "Recipient has no number." }, { status: 400 });
    }

    if (recipient.opted_out) {
      return NextResponse.json(
        { error: "Recipient has opted out." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const sentAtValue = action === "sent" ? nowIso : null;

    // 4. Upsert send record + append audit event
    const { error: upsertErr } = await supabase.from("sends").upsert(
      {
        campaign_id: campaign.id,
        recipient_id: recipient.id,
        sent_at: sentAtValue,
      },
      { onConflict: "campaign_id,recipient_id" }
    );

    if (upsertErr) {
      return NextResponse.json(
        { error: "Could not save progress" },
        { status: 500 }
      );
    }

    const { error: eventErr } = await supabase.from("send_events").insert({
      campaign_id: campaign.id,
      recipient_id: recipient.id,
      member_id: member.id,
      action,
    });

    if (eventErr) {
      console.error("[member-send] Audit event insert failed");
    }

    return NextResponse.json({
      ok: true,
      recipientId: recipient.id,
      sentAt: sentAtValue,
    });
  } catch {
    return NextResponse.json(
      { error: "Unexpected error saving tap" },
      { status: 500 }
    );
  }
}
