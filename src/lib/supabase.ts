import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cachedClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (cachedClient) return cachedClient;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("Supabase server credentials (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) are not configured.");
  }

  cachedClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedClient;
}

export function getCampaignImagePublicUrl(imagePath: string): string {
  const supabase = getSupabaseAdmin();
  const { data } = supabase.storage.from("campaign-images").getPublicUrl(imagePath);
  return data.publicUrl;
}

/**
 * Paginates a PostgREST query/RPC in 1,000-row pages so tables with 36,600+ rows
 * are never silently truncated by PostgREST's default 1,000-row cap.
 */
export async function fetchAllPaged<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  pageSize = 1000
): Promise<T[]> {
  const results: T[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await fetchPage(offset, offset + pageSize - 1);
    if (error) {
      throw new Error(error.message);
    }
    const rows = data ?? [];
    results.push(...rows);
    if (rows.length < pageSize) break;
    offset += pageSize;
  }

  return results;
}
