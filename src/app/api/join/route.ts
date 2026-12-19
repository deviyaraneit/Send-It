import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  JOIN_BUCKET,
  JOIN_MAX_UPLOAD_BYTES,
  processJoinPhoto,
  validateJoinInput,
} from "@/lib/join";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipLimit = await enforceRateLimit("join-ip", ip, 40, 3600);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again after a while." },
        { status: 429 }
      );
    }

    const form = await request.formData();
    const checked = validateJoinInput({
      name: form.get("name"),
      booth: form.get("booth"),
      whatsapp: form.get("whatsapp"),
      address: form.get("address"),
    });
    if (!checked.ok) {
      return NextResponse.json({ error: checked.error }, { status: 400 });
    }
    const input = checked.value;

    const numberLimit = await enforceRateLimit(
      "join-number",
      input.whatsapp,
      8,
      3600
    );
    if (!numberLimit.allowed) {
      return NextResponse.json(
        { error: "Too many attempts for this number. Please try again later." },
        { status: 429 }
      );
    }

    const photo = form.get("photo");
    if (!(photo instanceof File) || photo.size === 0) {
      return NextResponse.json(
        { error: "Please add your photo." },
        { status: 400 }
      );
    }
    if (photo.size > JOIN_MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "The photo is too large. Please choose a smaller photo." },
        { status: 413 }
      );
    }

    let jpeg: Buffer;
    try {
      jpeg = await processJoinPhoto(Buffer.from(await photo.arrayBuffer()));
    } catch {
      return NextResponse.json(
        { error: "We could not read that photo. Please try another one." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    // One entry per WhatsApp number: a repeat submission updates the same entry.
    const { data: existing, error: lookupError } = await supabase
      .from("join_submissions")
      .select("id, submit_count")
      .eq("whatsapp", input.whatsapp)
      .maybeSingle();
    if (lookupError) throw new Error(lookupError.message);

    const id = existing?.id ?? crypto.randomUUID();
    const photoPath = `${id}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from(JOIN_BUCKET)
      .upload(photoPath, jpeg, { contentType: "image/jpeg", upsert: true });
    if (uploadError) throw new Error(uploadError.message);

    const now = new Date().toISOString();
    const { error: saveError } = existing
      ? await supabase
          .from("join_submissions")
          .update({
            name: input.name,
            booth_number: input.boothNumber,
            address: input.address,
            photo_path: photoPath,
            submit_count: (existing.submit_count ?? 1) + 1,
            updated_at: now,
          })
          .eq("id", id)
      : await supabase.from("join_submissions").insert({
          id,
          name: input.name,
          booth_number: input.boothNumber,
          whatsapp: input.whatsapp,
          address: input.address,
          photo_path: photoPath,
        });
    if (saveError) throw new Error(saveError.message);

    return NextResponse.json({ ok: true, updated: Boolean(existing) });
  } catch (err) {
    console.error("[join] submit failed", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
