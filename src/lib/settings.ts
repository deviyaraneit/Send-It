import { DEFAULT_SETTINGS } from "./message";
import { getSupabaseAdmin } from "./supabase";
import type { AppSettings } from "./types";

export async function getAppSettings(): Promise<AppSettings> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.from("settings").select("key, value");
    if (error || !data) {
      return { ...DEFAULT_SETTINGS };
    }

    const map = new Map(data.map((row) => [row.key, row.value]));
    const parsedThreshold = Number(
      map.get("behind_threshold") ?? DEFAULT_SETTINGS.behind_threshold
    );

    return {
      app_name: map.get("app_name")?.trim() || DEFAULT_SETTINGS.app_name,
      public_name:
        map.get("public_name")?.trim() || DEFAULT_SETTINGS.public_name,
      behind_threshold:
        Number.isFinite(parsedThreshold) &&
        parsedThreshold >= 0 &&
        parsedThreshold <= 100
          ? parsedThreshold
          : DEFAULT_SETTINGS.behind_threshold,
      message_template:
        map.get("message_template") ?? DEFAULT_SETTINGS.message_template,
      stop_line: map.get("stop_line") ?? DEFAULT_SETTINGS.stop_line,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function updateAppSettings(
  next: Partial<AppSettings>
): Promise<AppSettings> {
  const supabase = getSupabaseAdmin();
  const entries: Array<{ key: string; value: string; updated_at: string }> = [];
  const now = new Date().toISOString();

  if (next.app_name !== undefined) {
    entries.push({
      key: "app_name",
      value: next.app_name.trim() || DEFAULT_SETTINGS.app_name,
      updated_at: now,
    });
  }
  if (next.public_name !== undefined) {
    entries.push({
      key: "public_name",
      value: next.public_name.trim() || DEFAULT_SETTINGS.public_name,
      updated_at: now,
    });
  }
  if (next.behind_threshold !== undefined) {
    const clamped = Math.max(0, Math.min(100, Math.round(next.behind_threshold)));
    entries.push({
      key: "behind_threshold",
      value: String(clamped),
      updated_at: now,
    });
  }
  if (next.message_template !== undefined) {
    entries.push({
      key: "message_template",
      value: next.message_template,
      updated_at: now,
    });
  }
  if (next.stop_line !== undefined) {
    entries.push({
      key: "stop_line",
      value: next.stop_line,
      updated_at: now,
    });
  }

  if (entries.length > 0) {
    const { error } = await supabase
      .from("settings")
      .upsert(entries, { onConflict: "key" });
    if (error) {
      throw new Error(`Failed to save settings: ${error.message}`);
    }
  }

  return getAppSettings();
}
