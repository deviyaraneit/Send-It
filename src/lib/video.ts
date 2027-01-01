export interface CampaignVideo {
  provider: "youtube" | "instagram";
  id: string;
  /** Tidied link that is stored and used for the "Watch on ..." button. */
  watchUrl: string;
  embedUrl: string;
  /** Shorts and reels are tall. */
  vertical: boolean;
}

/** Accepts the usual "share" links. Anything else returns null. */
export function parseVideoUrl(input: string): CampaignVideo | null {
  let url: URL;
  try {
    const text = input.trim();
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);

  if (host === "youtube.com" || host === "youtu.be") {
    const short = parts[0] === "shorts";
    const id =
      host === "youtu.be"
        ? parts[0]
        : parts[0] === "watch"
          ? url.searchParams.get("v")
          : short || parts[0] === "embed" || parts[0] === "live"
            ? parts[1]
            : null;
    if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
    return {
      provider: "youtube",
      id,
      watchUrl: short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0`,
      vertical: short,
    };
  }

  if (host === "instagram.com") {
    // /reel/CODE, /p/CODE, /tv/CODE, optionally after a username.
    const at = parts.findIndex((p) => p === "reel" || p === "reels" || p === "p" || p === "tv");
    const id = at >= 0 && at <= 1 ? parts[at + 1] : undefined;
    if (!id || !/^[A-Za-z0-9_-]{5,}$/.test(id)) return null;
    const kind = parts[at] === "reels" ? "reel" : parts[at];
    return {
      provider: "instagram",
      id,
      watchUrl: `https://www.instagram.com/${kind}/${id}/`,
      embedUrl: `https://www.instagram.com/${kind}/${id}/embed/`,
      vertical: true,
    };
  }

  return null;
}

/** The cover picture link inside Instagram's public embed page. Only Instagram's own picture servers are accepted. */
export function findInstagramCover(html: string): string | null {
  const tag = /<img[^>]*\bEmbeddedMediaImage\b[^>]*>/.exec(html)?.[0];
  const src = tag && /\ssrc="([^"]+)"/.exec(tag)?.[1];
  if (!src) return null;
  try {
    const url = new URL(src.replace(/&amp;/g, "&"));
    return url.protocol === "https:" && /\.(cdninstagram\.com|fbcdn\.net)$/.test(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

async function get(url: string): Promise<Response | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

async function getPicture(url: string): Promise<Buffer | null> {
  const res = await get(url);
  if (!res?.headers.get("content-type")?.startsWith("image/")) return null;
  return Buffer.from(await res.arrayBuffer());
}

/** The video's own cover picture, or null (private post, or the site did not answer). */
export async function fetchVideoCover(video: CampaignVideo): Promise<Buffer | null> {
  if (video.provider === "youtube") {
    const base = `https://i.ytimg.com/vi/${video.id}`;
    return (await getPicture(`${base}/maxresdefault.jpg`)) ?? getPicture(`${base}/hqdefault.jpg`);
  }
  const page = await get(video.embedUrl);
  const cover = page && findInstagramCover(await page.text());
  const picture = cover ? await getPicture(cover) : null;
  return picture ?? getPicture(`https://www.instagram.com/p/${video.id}/media/?size=l`);
}

export const NO_COVER = "Could not get the picture from this link (the post may be private). Please add a cover picture.";
