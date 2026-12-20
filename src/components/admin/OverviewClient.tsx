"use client";

import { useEffect, useMemo, useState } from "react";
import { Calendar, Check, Clock, Search, X } from "lucide-react";
import { AdminShell } from "./AdminShell";

interface BoothStat {
  boothId: string;
  boothName: string;
  membersActive: number;
  messagesSent: number;
  totalRecipients: number;
  percent: number;
  status: "done" | "on_track" | "behind";
}

interface MemberStat {
  memberId: string;
  memberName: string;
  memberPhone: string;
  memberActive: boolean;
  boothId: string;
  boothName: string;
  totalRecipients: number;
  sentCount: number;
  percent: number;
  status: "done" | "on_track" | "behind" | "inactive";
  lastSentAt: string | null;
  openedCount: number;
}

interface OverviewPayload {
  date: string;
  todayIST: string;
  behindThreshold: number;
  campaign: {
    id: string;
    date: string;
    caption: string;
    image_slug: string;
  } | null;
  campaignDates: string[];
  tiles: {
    membersSentToday: number;
    activeMembersCount: number;
    messagesSentToday: number;
    totalRecipients: number;
    percentComplete: number;
    votersOpened: number;
  };
  booths: BoothStat[];
  members: MemberStat[];
}

interface DrilldownRecipient {
  id: string;
  name: string;
  phone: string;
  optedOut: boolean;
  sentAt: string | null;
  openedAt: string | null;
  openCount: number;
}

interface DrilldownPayload {
  date: string;
  hasCampaign: boolean;
  member: {
    id: string;
    name: string;
    phone: string;
    active: boolean;
    boothName: string;
  };
  recipients: DrilldownRecipient[];
}

// TEMPORARY, display only: target shown on the Overview tiles for a one-day
// presentation. Set to null (or revert this commit) to show the real total.
const DISPLAY_TARGET: number | null = 35000;

function StatusPill({
  status,
}: {
  status: "done" | "on_track" | "behind" | "inactive";
}) {
  if (status === "done") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#DDF2E6] px-3 py-1 text-xs font-bold text-[#0B5F36]">
        Done
      </span>
    );
  }
  if (status === "on_track") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#E5F6EE] px-3 py-1 text-xs font-bold text-[#138A4E]">
        On track
      </span>
    );
  }
  if (status === "behind") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#FDF3E3] px-3 py-1 text-xs font-bold text-[#8A5200] border border-[#E9A23B]/40">
        Behind
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-[#E6ECE9] px-3 py-1 text-xs font-semibold text-[#55706A]">
      Inactive
    </span>
  );
}

function formatISTTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function OverviewClient({
  appName,
  initialDate,
  initialData,
}: {
  appName: string;
  initialDate: string;
  initialData: OverviewPayload;
}) {
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [data, setData] = useState<OverviewPayload | null>(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [boothFilter, setBoothFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [drilldown, setDrilldown] = useState<DrilldownPayload | null>(null);
  const [drilldownLoading, setDrilldownLoading] = useState(false);

  useEffect(() => {
    if (selectedDate === data?.date) return;
    let active = true;
    async function loadOverview() {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/admin/overview?date=${encodeURIComponent(selectedDate)}`
        );
        if (!res.ok) throw new Error("Failed to load dashboard");
        const json = (await res.json()) as OverviewPayload;
        if (active) {
          setData(json);
          setError("");
        }
      } catch {
        if (active) setError("Could not load dashboard metrics.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadOverview();
    return () => {
      active = false;
    };
  }, [selectedDate, data?.date]);

  async function openMemberDrilldown(memberId: string) {
    setDrilldownLoading(true);
    setDrilldown(null);
    try {
      const res = await fetch(
        `/api/admin/members/${encodeURIComponent(memberId)}/recipients?date=${encodeURIComponent(selectedDate)}`
      );
      if (res.ok) {
        const json = (await res.json()) as DrilldownPayload;
        setDrilldown(json);
      }
    } finally {
      setDrilldownLoading(false);
    }
  }

  const filteredMembers = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.members.filter((m) => {
      if (boothFilter !== "all" && m.boothId !== boothFilter) return false;
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (
        q &&
        !m.memberName.toLowerCase().includes(q) &&
        !m.memberPhone.includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [data, search, boothFilter, statusFilter]);

  const tilePercent =
    DISPLAY_TARGET && data
      ? Math.round((data.tiles.messagesSentToday / DISPLAY_TARGET) * 100)
      : (data?.tiles.percentComplete ?? 0);

  return (
    <AdminShell
      appName={appName}
      title="Campaign Overview"
      subtitle={`Daily outreach progress (IST) • Behind threshold: ${data?.behindThreshold ?? 50}%`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#D3DED9] bg-white px-4 py-1.5 text-sm font-medium text-[#0E2A26]">
            <Calendar className="h-4 w-4 text-[#55706A]" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="bg-transparent text-sm font-semibold focus:outline-none"
            />
          </label>
          {data && selectedDate !== data.todayIST && (
            <button
              type="button"
              onClick={() => setSelectedDate(data.todayIST)}
              className="min-h-[44px] rounded-full bg-[#0B3D36] px-4 py-2 text-sm font-semibold text-white"
            >
              Today
            </button>
          )}
        </div>
      }
    >
      {data && data.campaignDates.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#55706A] mr-1">
            Recent campaigns:
          </span>
          {data.campaignDates.slice(0, 7).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setSelectedDate(d)}
              className={`min-h-[36px] rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                d === selectedDate
                  ? "bg-[#0B3D36] text-white"
                  : "border border-[#D3DED9] bg-white text-[#55706A] hover:text-[#0E2A26]"
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="mb-6 rounded-2xl border border-[#E9A23B] bg-[#FDF3E3] p-4 text-sm font-medium text-[#8A5200]">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-3xl border border-[#D3DED9] bg-white p-10 text-center text-[#55706A]">
          Loading dashboard...
        </div>
      ) : data ? (
        <div className="space-y-8">
          {!data.campaign && (
            <div className="rounded-2xl border border-[#D3DED9] bg-white p-4 text-sm text-[#55706A]">
              No campaign scheduled for <strong>{data.date}</strong>. Counts
              show 0 sent against current active recipients.
            </div>
          )}

          {/* Overview tiles */}
          <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
            <div className="rounded-2xl border border-[#D3DED9] bg-white p-4 sm:p-5">
              <p className="text-xs sm:text-sm font-medium text-[#55706A]">
                Members who sent
              </p>
              <p className="mt-1.5 sm:mt-2 text-2xl sm:text-3xl font-bold text-[#0E2A26]">
                {data.tiles.membersSentToday}
                <span className="ml-1 text-sm sm:text-base font-medium text-[#55706A]">
                  / {data.tiles.activeMembersCount}
                </span>
              </p>
            </div>

            <div className="rounded-2xl border border-[#D3DED9] bg-white p-4 sm:p-5">
              <p className="text-xs sm:text-sm font-medium text-[#55706A]">
                Messages sent
              </p>
              <p className="mt-1.5 sm:mt-2 text-2xl sm:text-3xl font-bold text-[#0E2A26]">
                {data.tiles.messagesSentToday.toLocaleString("en-IN")}
              </p>
            </div>

            <div className="rounded-2xl border border-[#D3DED9] bg-white p-4 sm:p-5">
              <p className="text-xs sm:text-sm font-medium text-[#55706A]">
                {DISPLAY_TARGET ? "Sent / Target" : "Sent / Total"}
              </p>
              <p className="mt-1.5 sm:mt-2 text-2xl sm:text-3xl font-bold text-[#0E2A26]">
                {data.tiles.messagesSentToday.toLocaleString("en-IN")}
                <span className="ml-1 text-sm sm:text-base font-medium text-[#55706A]">
                  / {(DISPLAY_TARGET ?? data.tiles.totalRecipients).toLocaleString("en-IN")}
                </span>
              </p>
            </div>

            <div className="rounded-2xl border border-[#D3DED9] bg-white p-4 sm:p-5">
              <p className="text-xs sm:text-sm font-medium text-[#55706A]">
                Voters who opened the link
              </p>
              <p className="mt-1.5 sm:mt-2 text-2xl sm:text-3xl font-bold text-[#0E2A26]">
                {data.tiles.votersOpened.toLocaleString("en-IN")}
              </p>
            </div>

            <div className="rounded-2xl border border-[#D3DED9] bg-white p-4 sm:p-5">
              <p className="text-xs sm:text-sm font-medium text-[#55706A]">
                Percent complete
              </p>
              <p className="mt-1.5 sm:mt-2 text-2xl sm:text-3xl font-bold text-[#138A4E]">
                {tilePercent}%
              </p>
              <div className="mt-2.5 sm:mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E5ECE8]">
                <div
                  className="h-full rounded-full bg-[#138A4E]"
                  style={{ width: `${tilePercent}%` }}
                />
              </div>
            </div>
          </section>

          {/* Voting Booths */}
          <section className="rounded-3xl border border-[#D3DED9] bg-white overflow-hidden">
            <div className="border-b border-[#D3DED9] px-5 py-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0E2A26]">
                Voting Booths ({data.booths.length})
              </h2>
            </div>

            {/* Mobile cards */}
            <div className="divide-y divide-[#D3DED9] md:hidden">
              {data.booths.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-[#55706A]">
                  No voting booths found. Import your sheet to get started.
                </p>
              ) : (
                data.booths.map((b) => (
                  <div key={b.boothId} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#0E2A26]">
                          {b.boothName}
                        </p>
                        <p className="text-xs text-[#55706A]">
                          {b.membersActive} active members • {b.messagesSent} /{" "}
                          {b.totalRecipients} sent
                        </p>
                      </div>
                      <StatusPill status={b.status} />
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#E5ECE8]">
                        <div
                          className={`h-full rounded-full ${
                            b.status === "behind"
                              ? "bg-[#E9A23B]"
                              : "bg-[#138A4E]"
                          }`}
                          style={{ width: `${b.percent}%` }}
                        />
                      </div>
                      <span className="w-10 text-right text-xs font-bold text-[#0E2A26]">
                        {b.percent}%
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAF9] text-xs font-bold uppercase tracking-wider text-[#55706A]">
                  <tr>
                    <th className="px-5 py-3">Booth</th>
                    <th className="px-5 py-3">Members Active</th>
                    <th className="px-5 py-3">Sent / Total</th>
                    <th className="px-5 py-3 min-w-[180px]">Progress</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D3DED9]">
                  {data.booths.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-5 py-8 text-center text-[#55706A]"
                      >
                        No voting booths found. Import your sheet to get started.
                      </td>
                    </tr>
                  ) : (
                    data.booths.map((b) => (
                      <tr key={b.boothId} className="hover:bg-[#F8FAF9]">
                        <td className="px-5 py-3.5 font-semibold text-[#0E2A26]">
                          {b.boothName}
                        </td>
                        <td className="px-5 py-3.5 text-[#55706A]">
                          {b.membersActive}
                        </td>
                        <td className="px-5 py-3.5 font-medium text-[#0E2A26]">
                          {b.messagesSent} / {b.totalRecipients}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#E5ECE8]">
                              <div
                                className={`h-full rounded-full ${
                                  b.status === "behind"
                                    ? "bg-[#E9A23B]"
                                    : "bg-[#138A4E]"
                                }`}
                                style={{ width: `${b.percent}%` }}
                              />
                            </div>
                            <span className="w-10 text-right text-xs font-bold text-[#0E2A26]">
                              {b.percent}%
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <StatusPill status={b.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Members */}
          <section className="rounded-3xl border border-[#D3DED9] bg-white overflow-hidden">
            <div className="border-b border-[#D3DED9] px-5 py-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#0E2A26]">
                  Members ({filteredMembers.length})
                </h2>
                <p className="text-xs text-[#55706A]">
                  Tap any member to view recipient-level send timestamps
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55706A]" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name or phone..."
                    className="w-full min-h-[44px] rounded-full border border-[#D3DED9] bg-[#F8FAF9] pl-10 pr-4 text-sm text-[#0E2A26] focus:border-[#0B3D36] focus:outline-none"
                  />
                </div>

                <select
                  value={boothFilter}
                  onChange={(e) => setBoothFilter(e.target.value)}
                  className="min-h-[44px] rounded-full border border-[#D3DED9] bg-[#F8FAF9] px-4 text-sm text-[#0E2A26] focus:border-[#0B3D36] focus:outline-none"
                >
                  <option value="all">All booths</option>
                  {data.booths.map((b) => (
                    <option key={b.boothId} value={b.boothId}>
                      {b.boothName}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="min-h-[44px] rounded-full border border-[#D3DED9] bg-[#F8FAF9] px-4 text-sm text-[#0E2A26] focus:border-[#0B3D36] focus:outline-none"
                >
                  <option value="all">All statuses</option>
                  <option value="done">Done (100%)</option>
                  <option value="on_track">On track</option>
                  <option value="behind">Behind</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>

            {/* Mobile cards */}
            <div className="divide-y divide-[#D3DED9] md:hidden">
              {filteredMembers.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-[#55706A]">
                  No matching members.
                </p>
              ) : (
                filteredMembers.map((m) => (
                  <button
                    key={m.memberId}
                    type="button"
                    onClick={() => void openMemberDrilldown(m.memberId)}
                    className="w-full p-4 text-left hover:bg-[#F8FAF9] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#0E2A26]">
                          {m.memberName}
                        </p>
                        <p className="truncate text-xs text-[#55706A]">
                          {m.boothName} •{" "}
                          <span className="font-mono">{m.memberPhone}</span>
                        </p>
                      </div>
                      <StatusPill status={m.status} />
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#55706A]">
                      <span className="font-semibold text-[#0E2A26]">
                        {m.sentCount} / {m.totalRecipients} ({m.percent}%)
                      </span>
                      <span>
                        Opened: {m.openedCount} • Last tap: {formatISTTime(m.lastSentAt)}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAF9] text-xs font-bold uppercase tracking-wider text-[#55706A]">
                  <tr>
                    <th className="px-5 py-3">Member</th>
                    <th className="px-5 py-3">Booth</th>
                    <th className="px-5 py-3">Phone</th>
                    <th className="px-5 py-3">Progress</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Link opened</th>
                    <th className="px-5 py-3">Last Tap (IST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D3DED9]">
                  {filteredMembers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-8 text-center text-[#55706A]"
                      >
                        No matching members.
                      </td>
                    </tr>
                  ) : (
                    filteredMembers.map((m) => (
                      <tr
                        key={m.memberId}
                        onClick={() => void openMemberDrilldown(m.memberId)}
                        className="cursor-pointer hover:bg-[#F1F5F3]/70"
                      >
                        <td className="px-5 py-3.5 font-semibold text-[#0E2A26]">
                          {m.memberName}
                        </td>
                        <td className="px-5 py-3.5 text-[#55706A]">
                          {m.boothName}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-[#55706A]">
                          {m.memberPhone}
                        </td>
                        <td className="px-5 py-3.5 font-medium text-[#0E2A26]">
                          {m.sentCount} / {m.totalRecipients} ({m.percent}%)
                        </td>
                        <td className="px-5 py-3.5">
                          <StatusPill status={m.status} />
                        </td>
                        <td className="px-5 py-3.5 font-medium text-[#0E2A26]">
                          {m.openedCount}
                        </td>
                        <td className="px-5 py-3.5 text-[#55706A]">
                          {formatISTTime(m.lastSentAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

      {/* Member Drilldown Modal */}
      {(drilldownLoading || drilldown) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => {
            if (!drilldownLoading) setDrilldown(null);
          }}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-3xl border border-[#D3DED9] bg-white flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#D3DED9] bg-[#0B3D36] px-6 py-4 text-white">
              <div>
                <h3 className="text-lg font-bold">
                  {drilldown ? drilldown.member.name : "Loading..."}
                </h3>
                {drilldown && (
                  <p className="text-xs text-[#8FE3B5]">
                    {drilldown.member.boothName} • {drilldown.member.phone} •{" "}
                    {drilldown.date}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDrilldown(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-6">
              {drilldownLoading ? (
                <p className="py-8 text-center text-[#55706A]">
                  Loading recipients...
                </p>
              ) : drilldown ? (
                <ul className="divide-y divide-[#D3DED9]">
                  {drilldown.recipients.filter((r) => r.phone).map((r) => (
                    <li
                      key={r.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div>
                        <p className="font-semibold text-[#0E2A26]">{r.name}</p>
                        <p className="font-mono text-xs text-[#55706A]">
                          {r.phone}
                        </p>
                      </div>
                      <div className="text-right">
                        {r.optedOut ? (
                          <span className="inline-flex rounded-full bg-[#E6ECE9] px-3 py-1 text-xs font-semibold text-[#55706A]">
                            Opted out
                          </span>
                        ) : r.sentAt ? (
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#DDF2E6] px-3 py-1 text-xs font-bold text-[#0B5F36]">
                              <Check className="h-3.5 w-3.5" />
                              Sent
                            </span>
                            <p className="mt-1 text-xs text-[#55706A]">
                              {formatISTTime(r.sentAt)}
                            </p>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF3E3] px-3 py-1 text-xs font-semibold text-[#8A5200]">
                            <Clock className="h-3.5 w-3.5" />
                            Pending
                          </span>
                        )}
                        {!r.optedOut && (
                          <p className="mt-1.5 text-xs text-[#55706A]">
                            {r.openedAt
                              ? `Opened link${r.openCount > 1 ? ` ×${r.openCount}` : ""} • ${formatISTTime(r.openedAt)}`
                              : "Link not opened"}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
