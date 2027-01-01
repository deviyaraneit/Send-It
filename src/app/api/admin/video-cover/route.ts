import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { processCampaignImage } from "@/lib/image";
import { fetchVideoCover, NO_COVER, parseVideoUrl } from "@/lib/video";

/** Shows the admin the picture that will be used for a video link. */
export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const video = parseVideoUrl(new URL(request.url).searchParams.get("url") ?? "");
  const raw = video && (await fetchVideoCover(video));
  const picture = raw && (await processCampaignImage(raw).catch(() => null));
  if (!picture) return NextResponse.json({ error: NO_COVER }, { status: 404 });
  return new NextResponse(new Uint8Array(picture.buffer), {
    headers: { "Content-Type": picture.mime, "Cache-Control": "private, max-age=600" },
  });
}
