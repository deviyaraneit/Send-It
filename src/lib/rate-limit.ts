import crypto from "node:crypto";
import { getSupabaseAdmin } from "./supabase";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: string;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function hashRateLimitKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

/**
 * Postgres-backed sliding/fixed window rate limiter so limits hold across
 * Vercel serverless instances without storing raw phone numbers or IPs.
 */
export async function enforceRateLimit(
  namespace: string,
  identifier: string,
  limit: number,
  windowSeconds: number,
  options: { failClosed?: boolean } = {}
): Promise<RateLimitResult> {
  const hashedKey = `${namespace}:${hashRateLimitKey(identifier)}`;
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.rpc("check_rate_limit", {
    p_key: hashedKey,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });

  if (error || !data || !Array.isArray(data) || data.length === 0) {
    // Fail open on transient DB errors rather than locking out legitimate members,
    // while logging only the non-sensitive namespace.
    console.error(`[rate-limit] RPC check failed for ${namespace}`);
    return {
      allowed: !options.failClosed,
      remaining: options.failClosed ? 0 : limit,
      resetAt: new Date(Date.now() + windowSeconds * 1000).toISOString(),
    };
  }

  const row = data[0] as {
    allowed: boolean;
    remaining: number;
    reset_at: string;
  };

  return {
    allowed: Boolean(row.allowed),
    remaining: Number(row.remaining ?? 0),
    resetAt: row.reset_at,
  };
}
