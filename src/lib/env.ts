export function getServerEnv() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const adminPassword = process.env.ADMIN_PASSWORD;
  const sessionSecret = process.env.SESSION_SECRET;

  if (!supabaseUrl) throw new Error("Missing SUPABASE_URL environment variable.");
  if (!supabaseServiceRoleKey) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY environment variable.");
  }
  if (!adminPassword) throw new Error("Missing ADMIN_PASSWORD environment variable.");
  if (!sessionSecret) throw new Error("Missing SESSION_SECRET environment variable.");

  return {
    supabaseUrl,
    supabaseServiceRoleKey,
    adminPassword,
    sessionSecret,
  };
}

export function getPublicBaseUrl(fallbackOrigin?: string): string {
  const configured = (process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_BASE_URL)?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (fallbackOrigin) {
    return fallbackOrigin.replace(/\/+$/, "");
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return "http://localhost:3000";
}
