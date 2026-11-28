import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings";
import { fetchAllPaged, getSupabaseAdmin } from "@/lib/supabase";
import { getTodayIST, isValidDateString } from "@/lib/time";
import type { Campaign, CampaignMemberStat } from "@/lib/types";

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const requestedDate = searchParams.get("date");
  const date =
    requestedDate && isValidDateString(requestedDate)
      ? requestedDate
      : getTodayIST();

  const supabase = getSupabaseAdmin();
  const [settings, campaignRes, allDatesRes, memberStats] = await Promise.all([
    getAppSettings(),
    supabase.from("campaigns").select("*").eq("date", date).maybeSingle(),
    supabase
      .from("campaigns")
      .select("date")
      .order("date", { ascending: false })
      .limit(90),
    fetchAllPaged<CampaignMemberStat>((from, to) =>
      supabase
        .rpc("get_campaign_dashboard_stats", { p_date: date })
        .range(from, to)
    ),
  ]);

  const threshold = settings.behind_threshold;
  const activeMembers = memberStats.filter((m) => m.member_active);

  let membersSentToday = 0;
  let messagesSentToday = 0;
  let totalRecipients = 0;

  for (const m of activeMembers) {
    const sent = Number(m.sent_count || 0);
    const total = Number(m.total_recipients || 0);
    if (sent > 0) membersSentToday++;
    messagesSentToday += sent;
    totalRecipients += total;
  }

  const percentComplete =
    totalRecipients > 0
      ? Math.round((messagesSentToday / totalRecipients) * 100)
      : 0;

  // Group by booth
  const boothMap = new Map<
    string,
    {
      boothId: string;
      boothName: string;
      membersActive: number;
      messagesSent: number;
      totalRecipients: number;
    }
  >();

  for (const m of activeMembers) {
    const sent = Number(m.sent_count || 0);
    const total = Number(m.total_recipients || 0);
    const existing = boothMap.get(m.booth_id);
    if (existing) {
      existing.membersActive += 1;
      existing.messagesSent += sent;
      existing.totalRecipients += total;
    } else {
      boothMap.set(m.booth_id, {
        boothId: m.booth_id,
        boothName: m.booth_name,
        membersActive: 1,
        messagesSent: sent,
        totalRecipients: total,
      });
    }
  }

  const booths = Array.from(boothMap.values()).map((b) => {
    const percent =
      b.totalRecipients > 0
        ? Math.round((b.messagesSent / b.totalRecipients) * 100)
        : 0;
    const status =
      b.totalRecipients > 0 && percent >= 100
        ? "done"
        : percent >= threshold
          ? "on_track"
          : "behind";
    return { ...b, percent, status };
  });

  const members = memberStats
    .map((m) => {
      const sentCount = Number(m.sent_count || 0);
      const total = Number(m.total_recipients || 0);
      const percent = total > 0 ? Math.round((sentCount / total) * 100) : 0;
      const status = !m.member_active
        ? "inactive"
        : total > 0 && percent >= 100
          ? "done"
          : percent >= threshold
            ? "on_track"
            : "behind";
      return {
        memberId: m.member_id,
        memberName: m.member_name,
        memberPhone: m.member_phone,
        memberActive: m.member_active,
        boothId: m.booth_id,
        boothName: m.booth_name,
        totalRecipients: total,
        sentCount,
        percent,
        status,
        lastSentAt: m.last_sent_at,
      };
    })
    .sort((a, b) => {
      if (b.percent !== a.percent) return b.percent - a.percent;
      if (b.sentCount !== a.sentCount) return b.sentCount - a.sentCount;
      return a.memberName.localeCompare(b.memberName);
    });

  return NextResponse.json({
    date,
    todayIST: getTodayIST(),
    behindThreshold: threshold,
    campaign: (campaignRes.data as Campaign | null) ?? null,
    campaignDates: (allDatesRes.data ?? []).map((c) => c.date),
    tiles: {
      membersSentToday,
      activeMembersCount: activeMembers.length,
      messagesSentToday,
      totalRecipients,
      percentComplete,
    },
    booths,
    members,
  });
}
