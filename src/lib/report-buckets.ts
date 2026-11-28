export type ReportGranularity = "daily" | "weekly" | "monthly";

export interface DailyReportInput {
  campaign_id: string;
  date: string;
  caption: string;
  total_active_recipients: number;
  total_sent: number;
  completion_percent: number;
  members_sent_at_least_once: number;
  members_completed: number;
  active_members_count: number;
  send_events_count: number;
  undo_events_count: number;
}

export interface ReportBucket {
  key: string;
  label: string;
  fullLabel: string;
  campaignsCount: number;
  totalSent: number;
  totalTarget: number;
  completionPercent: number;
  avgMembersSent: number;
  totalMembersCompleted: number;
  activeMembersCount: number;
  sendEventsCount: number;
  undoEventsCount: number;
}

export interface ReportSummary {
  totalCampaigns: number;
  totalMessagesSent: number;
  avgCompletionPercent: number;
  totalMemberCompletions: number;
  peakDayDate: string | null;
  peakDaySent: number;
}

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function parseUTCDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

function toISODateUTC(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getMondayKey(dateStr: string): string {
  const dt = parseUTCDate(dateStr);
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return toISODateUTC(dt);
}

function formatDayShort(dateStr: string): string {
  const dt = parseUTCDate(dateStr);
  return `${dt.getUTCDate()} ${MONTHS_SHORT[dt.getUTCMonth()]}`;
}

function formatDayFull(dateStr: string): string {
  const dt = parseUTCDate(dateStr);
  return `${dt.getUTCDate()} ${MONTHS_SHORT[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

export function aggregateReports(
  reports: DailyReportInput[],
  granularity: ReportGranularity
): ReportBucket[] {
  const sortedAsc = [...reports].sort((a, b) => a.date.localeCompare(b.date));

  const map = new Map<
    string,
    {
      key: string;
      label: string;
      fullLabel: string;
      campaignsCount: number;
      totalSent: number;
      totalTarget: number;
      sumMembersSent: number;
      totalMembersCompleted: number;
      activeMembersCount: number;
      sendEventsCount: number;
      undoEventsCount: number;
    }
  >();

  for (const r of sortedAsc) {
    let key = r.date;
    let label = formatDayShort(r.date);
    let fullLabel = formatDayFull(r.date);

    if (granularity === "weekly") {
      key = getMondayKey(r.date);
      label = `Wk ${formatDayShort(key)}`;
      fullLabel = `Week of ${formatDayFull(key)}`;
    } else if (granularity === "monthly") {
      key = r.date.slice(0, 7);
      const [y, m] = key.split("-").map(Number);
      const monthIdx = Math.max(0, Math.min(11, (m || 1) - 1));
      label = `${MONTHS_SHORT[monthIdx]} ${y}`;
      fullLabel = `${MONTHS_LONG[monthIdx]} ${y}`;
    }

    const existing = map.get(key);
    if (existing) {
      existing.campaignsCount += 1;
      existing.totalSent += r.total_sent;
      existing.totalTarget += r.total_active_recipients;
      existing.sumMembersSent += r.members_sent_at_least_once;
      existing.totalMembersCompleted += r.members_completed;
      existing.activeMembersCount = Math.max(
        existing.activeMembersCount,
        r.active_members_count
      );
      existing.sendEventsCount += r.send_events_count;
      existing.undoEventsCount += r.undo_events_count;
    } else {
      map.set(key, {
        key,
        label,
        fullLabel,
        campaignsCount: 1,
        totalSent: r.total_sent,
        totalTarget: r.total_active_recipients,
        sumMembersSent: r.members_sent_at_least_once,
        totalMembersCompleted: r.members_completed,
        activeMembersCount: r.active_members_count,
        sendEventsCount: r.send_events_count,
        undoEventsCount: r.undo_events_count,
      });
    }
  }

  return Array.from(map.values()).map((b) => ({
    key: b.key,
    label: b.label,
    fullLabel: b.fullLabel,
    campaignsCount: b.campaignsCount,
    totalSent: b.totalSent,
    totalTarget: b.totalTarget,
    completionPercent:
      b.totalTarget > 0 ? Math.round((b.totalSent / b.totalTarget) * 100) : 0,
    avgMembersSent: Math.round(b.sumMembersSent / b.campaignsCount),
    totalMembersCompleted: b.totalMembersCompleted,
    activeMembersCount: b.activeMembersCount,
    sendEventsCount: b.sendEventsCount,
    undoEventsCount: b.undoEventsCount,
  }));
}

export function computeReportSummary(
  reports: DailyReportInput[]
): ReportSummary {
  if (reports.length === 0) {
    return {
      totalCampaigns: 0,
      totalMessagesSent: 0,
      avgCompletionPercent: 0,
      totalMemberCompletions: 0,
      peakDayDate: null,
      peakDaySent: 0,
    };
  }

  let totalMessagesSent = 0;
  let totalTarget = 0;
  let totalMemberCompletions = 0;
  let peakDayDate: string | null = null;
  let peakDaySent = -1;

  for (const r of reports) {
    totalMessagesSent += r.total_sent;
    totalTarget += r.total_active_recipients;
    totalMemberCompletions += r.members_completed;
    if (r.total_sent > peakDaySent) {
      peakDaySent = r.total_sent;
      peakDayDate = r.date;
    }
  }

  return {
    totalCampaigns: reports.length,
    totalMessagesSent,
    avgCompletionPercent:
      totalTarget > 0 ? Math.round((totalMessagesSent / totalTarget) * 100) : 0,
    totalMemberCompletions,
    peakDayDate,
    peakDaySent: Math.max(0, peakDaySent),
  };
}
