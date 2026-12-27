import { buildImagePageUrl } from "./message";
import { getAppSettings } from "./settings";
import {
  fetchAllPaged,
  getCampaignImagePublicUrl,
  getSupabaseAdmin,
} from "./supabase";
import { getTodayIST, isValidDateString } from "./time";
import type {
  Campaign,
  CampaignMemberStat,
  DailyReportRow,
  MemberDirectoryRow,
} from "./types";
import type { DailyReportInput } from "./report-buckets";

export async function loadOverviewData(requestedDate?: string | null) {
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

  const openCountRes = await supabase.rpc("get_campaign_open_counts", { p_date: date });
  const openedByMember = new Map<string, number>(
    ((openCountRes.data ?? []) as Array<{ member_id: string; opened_count: number }>).map(
      (row) => [row.member_id, Number(row.opened_count)]
    )
  );

  const threshold = settings.behind_threshold;
  const activeMembers = memberStats.filter((m) => m.member_active);

  let membersSentToday = 0;
  let messagesSentToday = 0;
  let totalRecipients = 0;
  let votersOpened = 0;

  for (const m of activeMembers) {
    const sent = Number(m.sent_count || 0);
    const total = Number(m.total_recipients || 0);
    if (sent > 0) membersSentToday++;
    messagesSentToday += sent;
    totalRecipients += total;
    votersOpened += openedByMember.get(m.member_id) ?? 0;
  }

  const percentComplete =
    totalRecipients > 0
      ? Math.round((messagesSentToday / totalRecipients) * 100)
      : 0;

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
    const status: "done" | "on_track" | "behind" =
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
      const status: "done" | "on_track" | "behind" | "inactive" = !m.member_active
        ? "inactive"
        : total > 0 && percent >= 100
          ? "done"
          : percent >= threshold
            ? "on_track"
            : "behind";
      return {
        memberId: m.member_id,
        memberName: m.member_name,
        memberPhone: m.member_phone ?? "",
        memberActive: m.member_active,
        boothId: m.booth_id,
        boothName: m.booth_name,
        totalRecipients: total,
        sentCount,
        percent,
        status,
        lastSentAt: m.last_sent_at,
        openedCount: openedByMember.get(m.member_id) ?? 0,
      };
    })
    .sort((a, b) => {
      if (b.percent !== a.percent) return b.percent - a.percent;
      if (b.sentCount !== a.sentCount) return b.sentCount - a.sentCount;
      return a.memberName.localeCompare(b.memberName);
    });

  return {
    settings,
    overview: {
      date,
      todayIST: getTodayIST(),
      behindThreshold: threshold,
      campaign: (campaignRes.data as Campaign | null) ?? null,
      campaignDates: (allDatesRes.data ?? []).map((c) => c.date as string),
      tiles: {
        membersSentToday,
        activeMembersCount: activeMembers.length,
        messagesSentToday,
        totalRecipients,
        percentComplete,
        votersOpened,
      },
      booths,
      members,
    },
  };
}

export async function loadCampaignsData(baseUrl: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("campaigns")
    .select("*")
    .order("date", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as Campaign[]).map((c) => ({
    ...c,
    imageUrl: getCampaignImagePublicUrl(c.image_path),
    imagePageUrl: buildImagePageUrl(baseUrl, c.image_slug),
  }));
}

export async function loadMembersDirectoryData(baseUrl: string) {
  const supabase = getSupabaseAdmin();
  const rows = await fetchAllPaged<MemberDirectoryRow>((from, to) =>
    supabase.rpc("get_members_directory").range(from, to)
  );

  return rows.map((r) => ({
    ...r,
    member_phone: r.member_phone ?? "",
    active_recipients: Number(r.active_recipients || 0),
    opted_out_recipients: Number(r.opted_out_recipients || 0),
    link: `${baseUrl}/m/${r.token}`,
  }));
}

export async function loadReportsData(): Promise<DailyReportInput[]> {
  const supabase = getSupabaseAdmin();
  const rows = await fetchAllPaged<DailyReportRow>((from, to) =>
    supabase.rpc("get_daily_reports").range(from, to)
  );

  return rows.map((r) => {
    const totalActiveRecipients = Number(r.total_active_recipients || 0);
    const totalSent = Number(r.total_sent || 0);
    return {
      ...r,
      total_active_recipients: totalActiveRecipients,
      total_sent: totalSent,
      members_sent_at_least_once: Number(r.members_sent_at_least_once || 0),
      members_completed: Number(r.members_completed || 0),
      active_members_count: Number(r.active_members_count || 0),
      send_events_count: Number(r.send_events_count || 0),
      undo_events_count: Number(r.undo_events_count || 0),
      completion_percent:
        totalActiveRecipients > 0
          ? Math.round((totalSent / totalActiveRecipients) * 100)
          : 0,
    };
  });
}

interface RecipientJoined {
  id: string;
  name: string;
  phone: string;
  opted_out: boolean;
  members:
    | {
        name: string;
        booths: { name: string } | Array<{ name: string }> | null;
      }
    | Array<{
        name: string;
        booths: { name: string } | Array<{ name: string }> | null;
      }>
    | null;
}

function mapRecipientRow(r: RecipientJoined) {
  const m = Array.isArray(r.members) ? r.members[0] : r.members;
  const b = m ? (Array.isArray(m.booths) ? m.booths[0] : m.booths) : null;
  return {
    id: r.id,
    name: r.name,
    phone: r.phone,
    optedOut: r.opted_out,
    memberName: m?.name ?? "",
    boothName: b?.name ?? "",
  };
}

export async function loadOptOutsData(rawQuery = "") {
  const query = rawQuery.trim();
  const supabase = getSupabaseAdmin();

  const optedOutRows = await fetchAllPaged<RecipientJoined>((from, to) =>
    supabase
      .from("recipients")
      .select("id, name, phone, opted_out, members(name, booths(name))")
      .eq("opted_out", true)
      .order("name", { ascending: true })
      .range(from, to)
  );

  let searchResults: ReturnType<typeof mapRecipientRow>[] = [];
  if (query.length >= 2) {
    const safePattern = `%${query.replace(/[%_]/g, "")}%`;
    const { data, error } = await supabase
      .from("recipients")
      .select("id, name, phone, opted_out, members(name, booths(name))")
      .or(`name.ilike.${safePattern},phone.ilike.${safePattern}`)
      .limit(50);

    if (!error && data) {
      searchResults = (data as RecipientJoined[]).map(mapRecipientRow);
    }
  }

  return {
    optedOut: optedOutRows.map(mapRecipientRow),
    searchResults,
  };
}
