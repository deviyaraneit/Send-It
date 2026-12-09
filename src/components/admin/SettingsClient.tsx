"use client";

import { useMemo, useState } from "react";
import { Check, Send } from "lucide-react";
import { AdminShell } from "./AdminShell";
import {
  buildImagePageUrl,
  buildMessage,
  buildWhatsAppLink,
} from "@/lib/message";
import { normalizePhone } from "@/lib/phone";
import type { AppSettings } from "@/lib/types";

export function SettingsClient({
  initialSettings,
  baseUrl,
}: {
  initialSettings: AppSettings;
  baseUrl: string;
}) {
  const [appName, setAppName] = useState(initialSettings.app_name);
  const [publicName, setPublicName] = useState(initialSettings.public_name);
  const [behindThreshold, setBehindThreshold] = useState(
    String(initialSettings.behind_threshold)
  );
  const [messageTemplate, setMessageTemplate] = useState(
    initialSettings.message_template
  );
  const [stopLine, setStopLine] = useState(initialSettings.stop_line);

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [error, setError] = useState("");

  const [testPhone, setTestPhone] = useState("");

  const previewText = useMemo(() => {
    return buildMessage(messageTemplate, {
      name: "José D'Souza",
      member: "Aarav Sharma",
      caption:
        "Good morning! Join our neighbourhood town hall this Sunday at 10 AM.",
      image_url: buildImagePageUrl(baseUrl, "sample-preview"),
      stop_line: stopLine,
    });
  }, [messageTemplate, stopLine, baseUrl]);

  const normalizedTest = useMemo(() => normalizePhone(testPhone), [testPhone]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg("");
    setError("");

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          app_name: appName,
          public_name: publicName,
          behind_threshold: Number(behindThreshold),
          message_template: messageTemplate,
          stop_line: stopLine,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        settings?: AppSettings;
      };
      if (!res.ok) {
        setError(json.error || "Failed to save settings.");
        return;
      }

      if (json.settings) {
        setAppName(json.settings.app_name);
        setPublicName(json.settings.public_name);
        setBehindThreshold(String(json.settings.behind_threshold));
        setMessageTemplate(json.settings.message_template);
        setStopLine(json.settings.stop_line);
      }
      setSavedMsg("Settings saved.");
    } catch {
      setError("Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminShell
      appName={appName}
      title="Settings"
      subtitle="Configure app branding, booth progress threshold, and message template."
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 rounded-3xl border border-[#D3DED9] bg-white p-6 space-y-5"
        >
          <div>
            <label className="block text-sm font-semibold text-[#0E2A26] mb-1.5">
              App Name
            </label>
            <input
              type="text"
              required
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              className="min-h-[46px] w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] px-4 text-base"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#0E2A26] mb-1.5">
              Name shown on the public link page
            </label>
            <input
              type="text"
              required
              value={publicName}
              onChange={(e) => setPublicName(e.target.value)}
              className="min-h-[46px] w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] px-4 text-base"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#0E2A26] mb-1.5">
              &ldquo;Behind&rdquo; Threshold (%)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              required
              value={behindThreshold}
              onChange={(e) => setBehindThreshold(e.target.value)}
              className="min-h-[46px] w-40 rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] px-4 text-base"
            />
            <p className="mt-1 text-xs text-[#55706A]">
              Booths and members below this percentage show &ldquo;Behind&rdquo;.
            </p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#0E2A26] mb-1.5">
              Message Template
            </label>
            <textarea
              rows={5}
              required
              value={messageTemplate}
              onChange={(e) => setMessageTemplate(e.target.value)}
              className="w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] p-4 text-sm font-mono"
            />
            <p className="mt-1.5 text-xs text-[#55706A]">
              Placeholders: <code>{"{name}"}</code>, <code>{"{member}"}</code>,{" "}
              <code>{"{caption}"}</code>, <code>{"{image_url}"}</code>, optional{" "}
              <code>{"{stop_line}"}</code>
            </p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#0E2A26] mb-1.5">
              Optional Stop Line (blank by default)
            </label>
            <input
              type="text"
              value={stopLine}
              onChange={(e) => setStopLine(e.target.value)}
              placeholder="Leave blank to omit, or enter opt-out text if using {stop_line}"
              className="min-h-[46px] w-full rounded-2xl border border-[#D3DED9] bg-[#F8FAF9] px-4 text-sm"
            />
          </div>

          {error && (
            <div className="rounded-2xl bg-[#FDF3E3] px-4 py-3 text-sm font-medium text-[#8A5200]">
              {error}
            </div>
          )}

          {savedMsg && (
            <div className="inline-flex items-center gap-2 rounded-2xl bg-[#DDF2E6] px-4 py-3 text-sm font-semibold text-[#0B5F36]">
              <Check className="h-4 w-4" />
              {savedMsg}
            </div>
          )}

          <div>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[48px] rounded-full bg-[#0B3D36] px-7 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>

        <section className="lg:col-span-5 rounded-3xl border border-[#D3DED9] bg-white p-6 space-y-4 h-fit">
          <h2 className="text-lg font-bold text-[#0E2A26]">
            Live Template Preview
          </h2>
          <div className="rounded-2xl border border-[#D3DED9] bg-[#EFFAF3] p-4 whitespace-pre-wrap text-sm text-[#0E2A26]">
            {previewText}
          </div>

          <div className="pt-2 border-t border-[#D3DED9] space-y-2.5">
            <label className="block text-sm font-semibold text-[#0E2A26]">
              Send test to my number
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="tel"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="10-digit or 91XXXXXXXXXX"
                className="min-h-[44px] flex-1 rounded-full border border-[#D3DED9] bg-[#F8FAF9] px-4 text-sm"
              />
              {normalizedTest.valid ? (
                <a
                  href={buildWhatsAppLink(normalizedTest.phone, previewText)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#138A4E] px-5 py-2 text-sm font-bold text-white"
                >
                  <Send className="h-4 w-4" />
                  Test
                </a>
              ) : (
                <span className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#E6ECE9] px-4 text-xs font-semibold text-[#55706A]">
                  Enter valid number
                </span>
              )}
            </div>
          </div>
        </section>
      </div>
    </AdminShell>
  );
}
