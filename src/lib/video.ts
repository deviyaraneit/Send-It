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

/** YouTube's own thumbnail, largest first. Instagram offers none without sign-in. */
export async function fetchYouTubeThumbnail(id: string): Promise<Buffer | null> {
  for (const size of ["maxresdefault", "hqdefault"]) {
    try {
      const res = await fetch(`https://i.ytimg.com/vi/${id}/${size}.jpg`, {
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
    } catch {
      // try the next size
    }
  }
  return null;
}
