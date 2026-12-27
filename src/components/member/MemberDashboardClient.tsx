"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { Check, ClipboardList, LogOut, RotateCcw, Send, AlertCircle } from "lucide-react";
import { LocalGreeting } from "./LocalGreeting";
import { SignOutButton } from "./SignOutButton";
import { SHOW_VOTER_FORM_BUTTON } from "@/lib/voter-check";

export interface MemberRecipientItem {
  id: string;
  name: string;
  waUrl: string;
  sentAt: string | null;
}

interface MemberDashboardClientProps {
  appName: string;
  token: string;
  memberName: string;
  boothName: string;
  campaignId: string;
  campaignDateLabel: string;
  initialItems: MemberRecipientItem[];
}

type FailedAction = {
  recipientId: string;
  action: "sent" | "undone";
};

export function MemberDashboardClient({
  appName,
  token,
  memberName,
  boothName,
  campaignId,
  campaignDateLabel,
  initialItems,
}: MemberDashboardClientProps) {
  const [items, setItems] = useState<MemberRecipientItem[]>(initialItems);
  const [reviewingList, setReviewingList] = useState(false);
  const [failedMap, setFailedMap] = useState<Record<string, FailedAction>>({});
  const [savingIds, setSavingIds] = useState<Record<string, boolean>>({});
  const lockRef = useRef<Set<string>>(new Set());

  const { pendingItems, sentItems } = useMemo(() => {
    const pending: MemberRecipientItem[] = [];
    const sent: MemberRecipientItem[] = [];
    for (const item of items) {
      if (item.sentAt) {
        sent.push(item);
      } else {
        pending.push(item);
      }
    }
    return { pendingItems: pending, sentItems: sent };
  }, [items]);

  const totalCount = items.length;
  const sentCount = sentItems.length;
  const percent = totalCount > 0 ? Math.round((sentCount / totalCount) * 100) : 0;
  const isCompleted = totalCount > 0 && sentCount === totalCount;

  async function persistAction(
    recipientId: string,
    action: "sent" | "undone"
  ): Promise<void> {
    setSavingIds((prev) => ({ ...prev, [recipientId]: true }));
    setFailedMap((prev) => {
      if (!prev[recipientId]) return prev;
      const copy = { ...prev };
      delete copy[recipientId];
      return copy;
    });

    try {
      const response = await fetch(`/api/m/${encodeURIComponent(token)}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientId, campaignId, action }),
        keepalive: true,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
    } catch {
      setFailedMap((prev) => ({
        ...prev,
        [recipientId]: { recipientId, action },
      }));
    } finally {
      setSavingIds((prev) => {
        const copy = { ...prev };
        delete copy[recipientId];
        return copy;
      });
    }
  }

  function handleSendClick(
    e: React.MouseEvent<HTMLAnchorElement>,
    item: MemberRecipientItem
  ) {
    if (lockRef.current.has(item.id) || item.sentAt) {
      e.preventDefault();
      return;
    }

    // Guard against rapid accidental double-taps
    lockRef.current.add(item.id);
    setTimeout(() => {
      lockRef.current.delete(item.id);
    }, 800);

    const optimisticTime = new Date().toISOString();
    setItems((prev) =>
      prev.map((row) =>
        row.id === item.id ? { ...row, sentAt: optimisticTime } : row
      )
    );

    void persistAction(item.id, "sent");
    // Allow default anchor navigation to open WhatsApp cleanly on iOS & Android
  }

  function handleUndoClick(recipientId: string) {
    if (lockRef.current.has(recipientId)) return;
    lockRef.current.add(recipientId);
    setTimeout(() => {
      lockRef.current.delete(recipientId);
    }, 500);

    setItems((prev) =>
      prev.map((row) =>
        row.id === recipientId ? { ...row, sentAt: null } : row
      )
    );

    void persistAction(recipientId, "undone");
  }

  function handleRetry(recipientId: string) {
    const failed = failedMap[recipientId];
    if (!failed) return;
    void persistAction(recipientId, failed.action);
  }

  async function handleSignOut() {
    await fetch("/api/m/logout", { method: "POST" });
    window.location.href = "/m/login";
  }

  if (isCompleted && !reviewingList) {
    return (
      <main className="min-h-screen bg-[#0B3D36] text-white flex flex-col items-center justify-center px-5 py-10">
        <div className="w-full max-w-md text-center">
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-[#138A4E] text-white">
            <Check className="h-10 w-10 stroke-[2.5]" />
          </div>
          <p className="text-sm font-semibold uppercase tracking-widest text-[#8FE3B5] mb-2">
            {appName} • {campaignDateLabel}
          </p>
          <h1 className="text-3xl font-bold mb-3">Completed</h1>
          <p className="text-lg text-white/90 mb-2">
            Thank you, {memberName}.
          </p>
          <p className="text-base text-white/75 mb-8">
            All {totalCount} of {totalCount} messages for today are marked sent.
          </p>

          {Object.keys(failedMap).length > 0 && (
            <div className="mb-6 rounded-2xl bg-white/10 border border-white/20 p-4 text-left">
              <p className="text-sm font-medium text-[#8FE3B5] mb-2">
                Some updates didn&apos;t finish saving:
              </p>
              <button
                type="button"
                onClick={() => {
                  for (const key of Object.keys(failedMap)) {
                    handleRetry(key);
                  }
                }}
                className="min-h-[48px] w-full rounded-full bg-[#138A4E] px-5 py-3 text-base font-semibold text-white"
              >
                Tap to retry saving
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setReviewingList(true)}
            className="min-h-[48px] w-full rounded-full border border-white/30 bg-white/10 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-white/20"
          >
            Review list
          </button>
          <div className="mt-4">
            <SignOutButton />
          </div>
          {SHOW_VOTER_FORM_BUTTON && (
            <Link
              href={`/m/${token}/voters`}
              className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#8FE3B5] px-6 py-3 text-base font-bold text-[#0B3D36]"
            >
              My voters form
            </Link>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F1F5F3] pb-12">
      {/* Deep teal header */}
      <header className="bg-[#0B3D36] text-white px-4 pt-6 pb-7">
        <div className="mx-auto max-w-lg">
          <div className="flex items-center justify-between text-sm text-[#8FE3B5] font-semibold mb-2">
            <span>
              {appName} • {campaignDateLabel}
            </span>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-white/90 hover:bg-white/10"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
          <LocalGreeting memberName={memberName} />
          <p className="text-sm text-white/75 mt-1">{boothName}</p>

          {SHOW_VOTER_FORM_BUTTON && (
            <Link
              href={`/m/${token}/voters`}
              className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#8FE3B5] px-5 text-base font-bold text-[#0B3D36]"
            >
              <ClipboardList className="h-5 w-5" />
              My voters form
            </Link>
          )}

          {/* Progress card */}
          <div className="mt-5 rounded-2xl bg-white/10 p-4 backdrop-blur-xs">
            <div className="flex items-baseline justify-between gap-2 mb-2.5">
              <p className="text-lg font-bold text-white">
                Today: {sentCount} of {totalCount} done
              </p>
              <span className="text-sm font-semibold text-[#8FE3B5]">
                {percent}%
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-[#138A4E] transition-all duration-300"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>

          {isCompleted && reviewingList && (
            <button
              type="button"
              onClick={() => setReviewingList(false)}
              className="mt-4 min-h-[48px] w-full rounded-full bg-[#8FE3B5] px-5 py-2.5 text-base font-bold text-[#0B3D36]"
            >
              Back to Completed screen
            </button>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-lg px-4 pt-5 space-y-6">
        {totalCount === 0 && (
          <div className="rounded-2xl border border-[#D3DED9] bg-white p-6 text-center text-[#55706A]">
            No active recipients assigned to your list yet.
          </div>
        )}

        {/* Pending recipients first */}
        {pendingItems.length > 0 && (
          <section aria-label="Pending recipients">
            <div className="flex items-center justify-between mb-3 px-1">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#55706A]">
                To Send ({pendingItems.length})
              </h2>
            </div>

            <ul className="space-y-3">
              {pendingItems.map((item, idx) => {
                const isNext = idx === 0;
                const failed = failedMap[item.id];
                const isSaving = Boolean(savingIds[item.id]);

                return (
                  <li
                    key={item.id}
                    className={`rounded-2xl border bg-white p-4 transition-colors ${
                      isNext
                        ? "border-[#138A4E] ring-1 ring-[#138A4E]/20"
                        : "border-[#D3DED9]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {isNext && (
                          <span className="inline-block rounded-full bg-[#DDF2E6] px-2.5 py-0.5 text-xs font-bold text-[#0B5F36] mb-1">
                            Next
                          </span>
                        )}
                        <p className="truncate text-lg font-semibold text-[#0E2A26]">
                          {item.name}
                        </p>
                      </div>

                      <a
                        href={item.waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => handleSendClick(e, item)}
                        className={`inline-flex min-h-[48px] min-w-[116px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#138A4E] px-5 py-3 text-base font-bold text-white transition-opacity active:opacity-85 ${
                          isNext ? "next-send-pulse" : ""
                        }`}
                      >
                        <Send className="h-4 w-4" />
                        <span>Send</span>
                      </a>
                    </div>

                    {failed && (
                      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#FDF3E3] px-3 py-2 text-sm text-[#8A5200]">
                        <span className="inline-flex items-center gap-1.5">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          Couldn&apos;t save
                        </span>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleRetry(item.id)}
                          className="min-h-[40px] rounded-full bg-[#E9A23B] px-3.5 py-1.5 text-sm font-bold text-white"
                        >
                          {isSaving ? "Saving..." : "Tap to retry"}
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Sent recipients stay in the list below pending */}
        {sentItems.length > 0 && (
          <section aria-label="Sent recipients">
            <div className="flex items-center justify-between mb-3 px-1">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#55706A]">
                Sent ({sentItems.length})
              </h2>
            </div>

            <ul className="space-y-2.5">
              {sentItems.map((item) => {
                const failed = failedMap[item.id];
                const isSaving = Boolean(savingIds[item.id]);

                return (
                  <li
                    key={item.id}
                    className="rounded-2xl border border-[#B9DFCA] bg-[#EFFAF3] p-4 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-semibold text-[#0E2A26]">
                          {item.name}
                        </p>
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#DDF2E6] px-3 py-0.5 text-sm font-bold text-[#0B5F36]">
                          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                          Sent
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleUndoClick(item.id)}
                        className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#B9DFCA] bg-white px-4 py-2 text-sm font-semibold text-[#55706A] transition-colors hover:text-[#0E2A26]"
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>Undo</span>
                      </button>
                    </div>

                    {failed && (
                      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#FDF3E3] px-3 py-2 text-sm text-[#8A5200]">
                        <span className="inline-flex items-center gap-1.5">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          Couldn&apos;t save
                        </span>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleRetry(item.id)}
                          className="min-h-[40px] rounded-full bg-[#E9A23B] px-3.5 py-1.5 text-sm font-bold text-white"
                        >
                          {isSaving ? "Saving..." : "Tap to retry"}
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
