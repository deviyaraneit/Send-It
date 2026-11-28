import crypto from "node:crypto";

/**
 * Generates a 28-character URL-safe random token (>= 24 characters per brief).
 */
export function generateMemberToken(): string {
  return crypto.randomBytes(21).toString("base64url");
}

/**
 * Generates a unique slug for each campaign image page (/i/<slug>)
 * so WhatsApp never serves a cached preview of a previous image.
 */
export function generateCampaignSlug(dateStr: string): string {
  const compactDate = dateStr.replace(/-/g, "");
  const suffix = crypto.randomBytes(4).toString("hex");
  return `${compactDate}-${suffix}`;
}
