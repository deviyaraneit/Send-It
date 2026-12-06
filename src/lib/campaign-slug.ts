import type { SupabaseClient } from "@supabase/supabase-js";

const MONTHS = [
  "jan", "feb", "mar", "apr", "may", "jun",
  "jul", "aug", "sep", "oct", "nov", "dec",
];

export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Readable link slug, e.g. "community-update-6-dec-2026".
 * Falls back to "update" when the title is empty or has no latin letters.
 */
export function buildCampaignSlugBase(title: string | null | undefined, dateStr: string): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const namePart = slugify(title ?? "").slice(0, 50).replace(/-+$/g, "") || "update";
  const monthName = MONTHS[(month || 1) - 1] ?? "jan";
  return `${namePart}-${day}-${monthName}-${year}`;
}

/** Returns base, or base-2, base-3, ... so the slug is never reused. */
export async function uniqueCampaignSlug(
  supabase: SupabaseClient,
  base: string
): Promise<string> {
  for (let n = 1; n <= 50; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    const { data } = await supabase
      .from("campaigns")
      .select("id")
      .eq("image_slug", candidate)
      .maybeSingle();
    if (!data) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}
