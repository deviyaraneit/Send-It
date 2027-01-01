"use client";

import { useCallback, useMemo, useState } from "react";
import Image from "next/image";
import { ExternalLink, Pencil, Plus, Send, Check, X, Trash2 } from "lucide-react";
import { AdminShell } from "./AdminShell";
import { VideoCover } from "./VideoCover";
import {
  buildImagePageUrl,
  buildMessage,
  buildWhatsAppLink,
} from "@/lib/message";
import { normalizePhone } from "@/lib/phone";
import type { AppSettings } from "@/lib/types";
import { NO_COVER, parseVideoUrl } from "@/lib/video";

interface CampaignRow {
  id: string;
  date: string;
  caption: string;
  title: string | null;
  description: string | null;
  image_path: string;
  image_slug: string;
  image_width: number;
  image_height: number;
  imageUrl: string;
  imagePageUrl: string;
  video_url: string | null;
  created_at: string;
}

export function CampaignsClient({
  settings,
  todayIST,
  baseUrl,
  initialCampaigns,
}: {
  settings: AppSettings;
  todayIST: string;
  baseUrl: string;
  initialCampaigns: CampaignRow[];
}) {
  const [campaigns, setCampaigns] = useState<CampaignRow[]>(initialCampaigns);
  const [loading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Create form
  const [date, setDate] = useState(todayIST);
  const [caption, setCaption] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const [editVideoUrl, setEditVideoUrl] = useState("");
  const video = videoUrl.trim() ? parseVideoUrl(videoUrl) : null;
  const editVideo = editVideoUrl.trim() ? parseVideoUrl(editVideoUrl) : null;
  // The link whose picture could not be fetched: only then is an upload needed.
  const [noCoverFor, setNoCoverFor] = useState("");
  const needsPicture = !video || noCoverFor === video.watchUrl;

  // Live preview + test send
  const [testRecipientName, setTestRecipientName] = useState("José D'Souza");
  const [testMemberName, setTestMemberName] = useState("Aarav Sharma");
  const [testPhoneInput, setTestPhoneInput] = useState("");
  const [previewCampaignSlug, setPreviewCampaignSlug] = useState<string>(
    initialCampaigns[0]?.image_slug ?? ""
  );

  // Edit modal state
  const [editing, setEditing] = useState<CampaignRow | null>(null);
  const [editCaption, setEditCaption] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editImageFile, setEditImageFile] = useState<File | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadCampaigns = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/campaigns");
      if (!res.ok) throw new Error("Failed");
      const json = (await res.json()) as { campaigns: CampaignRow[] };
      setCampaigns(json.campaigns);
      if (json.campaigns.length > 0) {
        setPreviewCampaignSlug((prev) => prev || json.campaigns[0].image_slug);
      }
    } catch {
      setError("Failed to load campaigns.");
    }
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (videoUrl.trim() && !video) {
      setError("That link is not a YouTube or Instagram video link.");
      return;
    }
    if (!imageFile && needsPicture) {
      setError(video ? NO_COVER : "Please select an image to upload.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.set("date", date);
      fd.set("title", title);
      fd.set("description", description);
      fd.set("caption", caption);
      fd.set("videoUrl", videoUrl.trim());
      if (imageFile) fd.set("image", imageFile);

      const res = await fetch("/api/admin/campaigns", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        campaign?: CampaignRow & { processedBytes?: number };
      };

      if (!res.ok) {
        setError(json.error || "Could not create campaign.");
        return;
      }

      const kb = json.campaign?.processedBytes
        ? ` (${Math.round(json.campaign.processedBytes / 1024)} KB)`
        : "";
      setSuccess(`Campaign created for ${date}${kb}.`);
      setTitle("");
      setDescription("");
      setCaption("");
      setImageFile(null);
      setVideoUrl("");
      if (json.campaign) {
        setPreviewCampaignSlug(json.campaign.image_slug);
      }
      await loadCampaigns();
    } catch {
      setError("Network error while creating campaign.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(c: CampaignRow) {
    const ok = window.confirm(
      `Delete the campaign for ${c.date}?\n\nThis permanently removes the campaign, its image, its link, and all sent/not-sent records for that day. Members will no longer see it. This cannot be undone.`
    );
    if (!ok) return;

    setError("");
    setSuccess("");
    try {
      const res = await fetch(`/api/admin/campaigns/${c.id}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Could not delete campaign.");
        return;
      }
      setSuccess(`Deleted campaign for ${c.date}.`);
      setPreviewCampaignSlug((prev) => (prev === c.image_slug ? "" : prev));
      await loadCampaigns();
    } catch {
      setError("Network error while deleting campaign.");
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    setError("");
    setSuccess("");

    try {
      const fd = new FormData();
      fd.set("title", editTitle);
      fd.set("description", editDescription);
      fd.set("caption", editCaption);
      fd.set("videoUrl", editVideoUrl.trim());
      if (editImageFile) {
        fd.set("image", editImageFile);
      }

      const res = await fetch(`/api/admin/campaigns/${editing.id}`, {
        method: "PATCH",
        body: fd,
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Failed to update campaign.");
        return;
      }

      setSuccess(`Updated campaign for ${editing.date}.`);
      setEditing(null);
      setEditImageFile(null);
      await loadCampaigns();
    } catch {
      setError("Network error while updating campaign.");
    } finally {
      setSavingEdit(false);
    }
  }

  const activePreviewSlug = useMemo(() => {
    if (previewCampaignSlug) return previewCampaignSlug;
    return `${date.replace(/-/g, "")}-preview`;
  }, [previewCampaignSlug, date]);

  const activePreviewCaption = useMemo(() => {
    if (caption.trim()) return caption.trim();
    const matched = campaigns.find((c) => c.image_slug === previewCampaignSlug);
    return (
      matched?.caption ||
      "Join our community meeting this Sunday at 10 AM."
    );
  }, [caption, campaigns, previewCampaignSlug]);

  const previewMessage = useMemo(() => {
    return buildMessage(settings.message_template, {
      name: testRecipientName || "Friend",
      member: testMemberName || "Volunteer",
      caption: activePreviewCaption,
      image_url: buildImagePageUrl(baseUrl, activePreviewSlug),
      stop_line: settings.stop_line,
    });
  }, [
    settings.message_template,
    settings.stop_line,
    testRecipientName,
    testMemberName,
    activePreviewCaption,
    baseUrl,
    activePreviewSlug,
  ]);

  const normalizedTestPhone = useMemo(
    () => normalizePhone(testPhoneInput),
    [testPhoneInput]
  );

  const testWaLink = normalizedTestPhone.valid
    ? buildWhatsAppLink(normalizedTestPhone.phone, previewMessage)
    : null;

  return (
    <AdminShell
      appName={settings.app_name}
      title="Daily Campaigns"
      subtitle="One campaign per date (IST). Images are resized proportionally up to 1200×1200 and compressed under ~300 KB."
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Create campaign */}
        <section className="lg:col-span-7 rounded-3xl border border-[#D3DED9] bg-white p-6">
          <h2 className="text-lg font-bold text-[#0E2A26] mb-4 flex items-center gap-2">
            <Plus className="h-5 w-5 text-[#138A4E]" />
            Create Campaign
          </h2>

          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-[#0E2A26] mb-1.5">
                Campaign Date (IST)
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-[46px] w-full sm:w-64 rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] px-4 text-sm text-[#0E2A26] focus:border-[#0B3D36] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#0E2A26] mb-1.5">
                Preview Title
              </label>
              <input
                type="text"
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Shown in bold on the link preview card"
                className="min-h-[46px] w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] px-4 text-base text-[#0E2A26] focus:border-[#0B3D36] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#0E2A26] mb-1.5">
                Preview Description
              </label>
              <textarea
                rows={2}
                maxLength={300}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Shown under the title on the link preview card (leave blank to use the start of the caption)"
                className="w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] p-4 text-base text-[#0E2A26] focus:border-[#0B3D36] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#0E2A26] mb-1.5">
                Caption Text
              </label>
              <textarea
                required
                rows={4}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write today's message caption..."
                className="w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] p-4 text-base text-[#0E2A26] focus:border-[#0B3D36] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="campaign-video" className="block text-sm font-semibold text-[#0E2A26] mb-1.5">
                YouTube or Instagram video link (optional)
              </label>
              <input
                id="campaign-video"
                type="text"
                inputMode="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="Paste a video or reel link to show it instead of a picture"
                className="min-h-[46px] w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] px-4 text-base text-[#0E2A26] focus:border-[#0B3D36] focus:outline-none"
              />
              {videoUrl.trim() && !video && (
                <p className="mt-1 text-sm text-[#8A5200]">This is not a YouTube or Instagram video link.</p>
              )}
              {video && !imageFile && (
                <VideoCover key={video.watchUrl} link={video.watchUrl} onFailed={() => setNoCoverFor(video.watchUrl)} />
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#0E2A26] mb-1.5">
                {!video
                  ? "Campaign Image"
                  : needsPicture
                    ? "Cover picture"
                    : "Use a different picture (optional)"}
              </label>
              <input
                type="file"
                accept="image/*"
                required={needsPicture}
                onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                className="block w-full rounded-2xl border border-dashed border-[#D3DED9] bg-[#F8FAF9] p-3 text-sm text-[#55706A] file:mr-4 file:rounded-full file:border-0 file:bg-[#0B3D36] file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white"
              />
            </div>

            {error && (
              <div className="rounded-2xl bg-[#FDF3E3] px-4 py-3 text-sm font-medium text-[#8A5200]">
                {error}
              </div>
            )}

            {success && (
              <div className="rounded-2xl bg-[#DDF2E6] px-4 py-3 text-sm font-medium text-[#0B5F36]">
                {success}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[48px] rounded-full bg-[#138A4E] px-7 py-3 text-base font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {submitting ? "Processing & Publishing..." : "Publish Campaign"}
            </button>
          </form>
        </section>

        {/* Live preview & Send test to my number */}
        <section className="lg:col-span-5 rounded-3xl border border-[#D3DED9] bg-white p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#0E2A26]">
            Live Message Preview
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#55706A] mb-1">
                Sample {"{name}"}
              </label>
              <input
                type="text"
                value={testRecipientName}
                onChange={(e) => setTestRecipientName(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-[#D3DED9] bg-[#F8FAF9] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#55706A] mb-1">
                Sample {"{member}"}
              </label>
              <input
                type="text"
                value={testMemberName}
                onChange={(e) => setTestMemberName(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-[#D3DED9] bg-[#F8FAF9] px-3 text-sm"
              />
            </div>
          </div>

          {campaigns.length > 0 && !caption.trim() && (
            <div>
              <label className="block text-xs font-semibold text-[#55706A] mb-1">
                Previewing saved campaign
              </label>
              <select
                value={previewCampaignSlug}
                onChange={(e) => setPreviewCampaignSlug(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-[#D3DED9] bg-[#F8FAF9] px-3 text-sm"
              >
                {campaigns.map((c) => (
                  <option key={c.id} value={c.image_slug}>
                    {c.date} — /i/{c.image_slug}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="rounded-2xl border border-[#D3DED9] bg-[#EFFAF3] p-4 whitespace-pre-wrap text-sm text-[#0E2A26] leading-relaxed">
            {previewMessage}
          </div>

          <div className="pt-2 border-t border-[#D3DED9] space-y-2.5">
            <label className="block text-sm font-semibold text-[#0E2A26]">
              Send test to my number
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="tel"
                value={testPhoneInput}
                onChange={(e) => setTestPhoneInput(e.target.value)}
                placeholder="10-digit or 91XXXXXXXXXX"
                className="min-h-[46px] flex-1 rounded-full border border-[#D3DED9] bg-[#F8FAF9] px-4 text-sm"
              />
              {testWaLink ? (
                <a
                  href={testWaLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#138A4E] px-5 py-2.5 text-sm font-bold text-white"
                >
                  <Send className="h-4 w-4" />
                  Open WhatsApp Test
                </a>
              ) : (
                <span className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-[#E6ECE9] px-5 py-2.5 text-sm font-semibold text-[#55706A]">
                  Enter valid number
                </span>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Existing campaigns */}
      <section className="mt-8 rounded-3xl border border-[#D3DED9] bg-white overflow-hidden">
        <div className="border-b border-[#D3DED9] px-6 py-4">
          <h2 className="text-lg font-bold text-[#0E2A26]">
            Published Campaigns ({campaigns.length})
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-[#55706A]">
            Loading campaigns...
          </div>
        ) : campaigns.length === 0 ? (
          <div className="p-8 text-center text-[#55706A]">
            No campaigns created yet.
          </div>
        ) : (
          <ul className="divide-y divide-[#D3DED9]">
            {campaigns.map((c) => (
              <li
                key={c.id}
                className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-4">
                  <Image
                    src={c.imageUrl}
                    alt={c.date}
                    width={80}
                    height={80}
                    unoptimized
                    className="h-20 w-20 shrink-0 rounded-2xl border border-[#D3DED9] object-cover bg-[#F8FAF9]"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="rounded-full bg-[#0B3D36] px-3 py-0.5 text-xs font-bold text-white">
                        {c.date}
                      </span>
                      <span className="text-xs text-[#55706A]">
                        {c.image_width}×{c.image_height}
                      </span>
                      {c.video_url && (
                        <span className="rounded-full bg-[#DDF2E6] px-3 py-0.5 text-xs font-bold text-[#0B5F36]">
                          Video
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[#0E2A26] line-clamp-2 mb-2">
                      {c.caption}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <a
                        href={c.imagePageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#138A4E] hover:underline"
                      >
                        /i/{c.image_slug}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(c.imagePageUrl);
                          setCopiedId(c.id);
                          setTimeout(() => setCopiedId(null), 1500);
                        }}
                        className="inline-flex items-center gap-1 text-[#55706A] hover:text-[#0E2A26]"
                      >
                        {copiedId === c.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#138A4E]" />
                            Copied
                          </>
                        ) : (
                          "Copy link"
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex w-full shrink-0 gap-2 sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(c);
                    setEditCaption(c.caption);
                    setEditTitle(c.title ?? "");
                    setEditDescription(c.description ?? "");
                    setEditImageFile(null);
                    setEditVideoUrl(c.video_url ?? "");
                  }}
                  className="inline-flex min-h-[44px] w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#D3DED9] px-4 py-2 text-sm font-semibold text-[#0E2A26] hover:bg-[#F1F5F3]"
                >
                  <Pencil className="h-4 w-4" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(c)}
                  className="inline-flex min-h-[44px] w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#F2C9C0] px-4 py-2 text-sm font-semibold text-[#B3261E] hover:bg-[#FDECEA]"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setEditing(null)}
        >
          <div
            className="max-h-full overflow-y-auto w-full max-w-lg rounded-3xl border border-[#D3DED9] bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#0E2A26]">
                Edit Campaign ({editing.date})
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F1F5F3]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-[#0E2A26] mb-1">
                  Preview Title
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Shown in bold on the link preview card"
                  className="w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] px-3.5 py-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#0E2A26] mb-1">
                  Preview Description
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Shown under the title on the link preview card"
                  className="w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] p-3.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#0E2A26] mb-1">
                  Caption
                </label>
                <textarea
                  rows={4}
                  required
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className="w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] p-3.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="edit-video" className="block text-sm font-semibold text-[#0E2A26] mb-1">
                  Video link (leave empty to show the picture)
                </label>
                <input
                  id="edit-video"
                  type="text"
                  inputMode="url"
                  value={editVideoUrl}
                  onChange={(e) => setEditVideoUrl(e.target.value)}
                  placeholder="YouTube or Instagram link"
                  className="w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] px-3.5 py-3 text-sm"
                />
                {editVideo && !editImageFile && editVideo.watchUrl !== editing.video_url && (
                  <VideoCover key={editVideo.watchUrl} link={editVideo.watchUrl} />
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#0E2A26] mb-1">
                  Replace Image (optional — creates a fresh preview URL)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    setEditImageFile(e.target.files?.[0] ?? null)
                  }
                  className="block w-full rounded-2xl border border-dashed border-[#D3DED9] bg-[#F8FAF9] p-3 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="min-h-[44px] rounded-full border border-[#D3DED9] px-5 py-2 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="min-h-[44px] rounded-full bg-[#0B3D36] px-6 py-2 text-sm font-semibold text-white"
                >
                  {savingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
