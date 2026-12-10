import { slugify } from "./campaign-slug";

const CODE_PATTERN = /^[a-hj-km-np-z2-9]{6}$/;

/**
 * Personal link for one voter, e.g.
 * https://www.example.in/i/community-update-6-dec-2026/kumar-ekab8m
 * (campaign slug / voter first name + personal code)
 */
export function buildVoterLinkUrl(
  baseUrl: string,
  campaignSlug: string,
  voterName: string,
  linkCode: string
): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, "");
  const firstName = slugify(voterName.trim().split(/\s+/)[0] ?? "").slice(0, 20);
  const segment = firstName ? `${firstName}-${linkCode}` : linkCode;
  return `${cleanBase}/i/${encodeURIComponent(campaignSlug)}/${segment}`;
}

/** Returns the personal code from the last URL segment, or null if it is not one. */
export function codeFromVoterSegment(segment: string): string | null {
  const last = segment.toLowerCase().split("-").pop() ?? "";
  return CODE_PATTERN.test(last) ? last : null;
}

const BOT_PATTERN =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|facebot|whatsapp|telegram|slack|discord|linkedin|pinterest|embedly|curl|wget|python-requests|go-http-client|headless|lighthouse|vercel/i;

/** Link-preview crawlers and scripts, which should not count as a voter opening the link. */
export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent) return true;
  return BOT_PATTERN.test(userAgent);
}
