import { NextResponse } from "next/server";
import { loadCampaignsData } from "@/lib/admin-data";
import { isAdminAuthenticated } from "@/lib/auth";
import { getPublicBaseUrl } from "@/lib/env";
import { processCampaignImage } from "@/lib/image";
import { buildImagePageUrl } from "@/lib/message";
import { getCampaignImagePublicUrl, getSupabaseAdmin } from "@/lib/supabase";
import { isValidDateString } from "@/lib/time";
import { buildCampaignSlugBase, uniqueCampaignSlug } from "@/lib/campaign-slug";
import type { Campaign } from "@/lib/types";
import { fetchYouTubeThumbnail, parseVideoUrl } from "@/lib/video";

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const origin = new URL(request.url).origin;
    const baseUrl = getPublicBaseUrl(origin);
    const campaigns = await loadCampaignsData(baseUrl);
    return NextResponse.json({ campaigns });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load campaigns";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const date = String(formData.get("date") ?? "").trim();
    const caption = String(formData.get("caption") ?? "").trim();
    const title = String(formData.get("title") ?? "").trim().slice(0, 80) || null;
    const description =
      String(formData.get("description") ?? "").trim().slice(0, 300) || null;
    const image = formData.get("image");
    const videoRaw = String(formData.get("videoUrl") ?? "").trim();
    const video = videoRaw ? parseVideoUrl(videoRaw) : null;
    if (videoRaw && !video) {
      return NextResponse.json({ error: "That link is not a YouTube or Instagram video link." }, { status: 400 });
    }
    const upload = image instanceof File && image.size > 0 ? image : null;

    if (!isValidDateString(date)) {
      return NextResponse.json(
        { error: "Please choose a valid campaign date (YYYY-MM-DD)." },
        { status: 400 }
      );
    }

    if (!caption) {
      return NextResponse.json(
        { error: "Caption text is required." },
        { status: 400 }
      );
    }

    if (!upload && video?.provider !== "youtube") {
      return NextResponse.json(
        {
          error: video
            ? "Please add a cover picture. Instagram does not provide one."
            : "Please upload an image for the campaign.",
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    // Enforce 1 campaign per date
    const { data: existing } = await supabase
      .from("campaigns")
      .select("id")
      .eq("date", date)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        {
          error: `A campaign already exists for ${date}. Edit the existing campaign instead.`,
        },
        { status: 409 }
      );
    }

    const rawBuffer = upload
      ? Buffer.from(await upload.arrayBuffer())
      : await fetchYouTubeThumbnail(video!.id);
    if (!rawBuffer) {
      return NextResponse.json(
        { error: "Could not get the YouTube thumbnail. Please add a cover picture." },
        { status: 400 }
      );
    }
    const processed = await processCampaignImage(rawBuffer);

    const slug = await uniqueCampaignSlug(
      supabase,
      buildCampaignSlugBase(title, date)
    );
    const imagePath = `campaigns/${date}/${slug}.jpg`;

    const { error: uploadErr } = await supabase.storage
      .from("campaign-images")
      .upload(imagePath, processed.buffer, {
        contentType: processed.mime,
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json(
        { error: `Image upload failed: ${uploadErr.message}` },
        { status: 500 }
      );
    }

    const { data: created, error: insertErr } = await supabase
      .from("campaigns")
      .insert({
        date,
        caption,
        title,
        description,
        image_path: imagePath,
        image_slug: slug,
        image_width: processed.width,
        image_height: processed.height,
        image_mime: processed.mime,
        video_url: video?.watchUrl ?? null,
      })
      .select("*")
      .single();

    if (insertErr) {
      await supabase.storage.from("campaign-images").remove([imagePath]);
      if (insertErr.code === "23505") {
        return NextResponse.json(
          { error: `A campaign already exists for ${date}.` },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    const origin = new URL(request.url).origin;
    const baseUrl = getPublicBaseUrl(origin);
    const campaign = created as Campaign;

    return NextResponse.json({
      campaign: {
        ...campaign,
        imageUrl: getCampaignImagePublicUrl(campaign.image_path),
        imagePageUrl: buildImagePageUrl(baseUrl, campaign.image_slug),
        processedBytes: processed.sizeBytes,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create campaign.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
