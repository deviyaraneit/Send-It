import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getPublicBaseUrl } from "@/lib/env";
import { processCampaignImage } from "@/lib/image";
import { buildImagePageUrl } from "@/lib/message";
import { getCampaignImagePublicUrl, getSupabaseAdmin } from "@/lib/supabase";
import { buildCampaignSlugBase, uniqueCampaignSlug } from "@/lib/campaign-slug";
import type { Campaign } from "@/lib/types";
import { fetchYouTubeThumbnail, parseVideoUrl } from "@/lib/video";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const supabase = getSupabaseAdmin();

    const { data: existing, error: fetchErr } = await supabase
      .from("campaigns")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    const current = existing as Campaign;
    const formData = await request.formData();
    const caption = String(formData.get("caption") ?? "").trim();
    const title = String(formData.get("title") ?? "").trim().slice(0, 80) || null;
    const description =
      String(formData.get("description") ?? "").trim().slice(0, 300) || null;
    const image = formData.get("image");

    if (!caption) {
      return NextResponse.json(
        { error: "Caption text cannot be empty." },
        { status: 400 }
      );
    }

    const updates: Partial<Campaign> = { caption, title, description };
    let oldPathToDelete: string | null = null;
    let processedBytes: number | undefined;

    let rawBuffer: Buffer | null =
      image instanceof File && image.size > 0 ? Buffer.from(await image.arrayBuffer()) : null;

    if (formData.has("videoUrl")) {
      const videoRaw = String(formData.get("videoUrl") ?? "").trim();
      const video = videoRaw ? parseVideoUrl(videoRaw) : null;
      if (videoRaw && !video) {
        return NextResponse.json({ error: "That link is not a YouTube or Instagram video link." }, { status: 400 });
      }
      updates.video_url = video?.watchUrl ?? null;
      // A new YouTube video brings its own thumbnail unless a picture was chosen.
      if (!rawBuffer && video?.provider === "youtube" && video.watchUrl !== current.video_url) {
        rawBuffer = await fetchYouTubeThumbnail(video.id);
        if (!rawBuffer) {
          return NextResponse.json(
            { error: "Could not get the YouTube thumbnail. Please add a cover picture." },
            { status: 400 }
          );
        }
      }
    }

    if (rawBuffer) {
      const processed = await processCampaignImage(rawBuffer);
      processedBytes = processed.sizeBytes;

      // Fresh slug ensures WhatsApp never serves a stale cached link preview
      const newSlug = await uniqueCampaignSlug(
        supabase,
        buildCampaignSlugBase(title ?? current.title, current.date)
      );
      const newPath = `campaigns/${current.date}/${newSlug}.jpg`;

      const { error: uploadErr } = await supabase.storage
        .from("campaign-images")
        .upload(newPath, processed.buffer, {
          contentType: processed.mime,
          upsert: false,
        });

      if (uploadErr) {
        return NextResponse.json(
          { error: `Image upload failed: ${uploadErr.message}` },
          { status: 500 }
        );
      }

      oldPathToDelete = current.image_path;
      updates.image_path = newPath;
      updates.image_slug = newSlug;
      updates.image_width = processed.width;
      updates.image_height = processed.height;
      updates.image_mime = processed.mime;
    }

    const { data: updated, error: updateErr } = await supabase
      .from("campaigns")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }

    if (oldPathToDelete && oldPathToDelete !== updates.image_path) {
      await supabase.storage.from("campaign-images").remove([oldPathToDelete]);
    }

    const origin = new URL(request.url).origin;
    const baseUrl = getPublicBaseUrl(origin);
    const campaign = updated as Campaign;

    return NextResponse.json({
      campaign: {
        ...campaign,
        imageUrl: getCampaignImagePublicUrl(campaign.image_path),
        imagePageUrl: buildImagePageUrl(baseUrl, campaign.image_slug),
        processedBytes,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update campaign.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const supabase = getSupabaseAdmin();

    const { data: existing, error: fetchErr } = await supabase
      .from("campaigns")
      .select("id, image_path")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    // Sends and send events for this campaign are removed by ON DELETE CASCADE
    const { error: deleteErr } = await supabase
      .from("campaigns")
      .delete()
      .eq("id", id);

    if (deleteErr) {
      return NextResponse.json({ error: deleteErr.message }, { status: 500 });
    }

    await supabase.storage
      .from("campaign-images")
      .remove([existing.image_path as string]);

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to delete campaign.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
