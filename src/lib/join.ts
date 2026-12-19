import sharp from "sharp";
import { normalizePhone } from "./phone";

// Standalone "join" form (deviyarane.in/join). Nothing here touches members/recipients.

export const JOIN_BUCKET = "join-photos";
export const JOIN_BOOTH_COUNT = 61;
/** The browser already shrinks photos; this is the most the server will accept. */
export const JOIN_MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const PHOTO_TARGET_BYTES = 250 * 1024;

export interface JoinInput {
  name: string;
  boothNumber: number;
  whatsapp: string; // 10 digits, no country code
  address: string;
}

export type JoinValidation =
  | { ok: true; value: JoinInput }
  | { ok: false; error: string };

export function validateJoinInput(raw: {
  name: unknown;
  booth: unknown;
  whatsapp: unknown;
  address: unknown;
}): JoinValidation {
  const name = String(raw.name ?? "").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 80) {
    return { ok: false, error: "Please enter your full name." };
  }

  const boothNumber = Number(String(raw.booth ?? "").trim());
  if (
    !Number.isInteger(boothNumber) ||
    boothNumber < 1 ||
    boothNumber > JOIN_BOOTH_COUNT
  ) {
    return { ok: false, error: "Please choose your booth number." };
  }

  const phone = normalizePhone(raw.whatsapp);
  if (!phone.valid) {
    return { ok: false, error: "Please enter a valid 10-digit WhatsApp number." };
  }
  const whatsapp = phone.phone.slice(2);
  if (!/^[6-9]\d{9}$/.test(whatsapp)) {
    return { ok: false, error: "Please enter a valid 10-digit WhatsApp number." };
  }

  const address = String(raw.address ?? "").replace(/\s+/g, " ").trim();
  if (address.length < 5 || address.length > 300) {
    return { ok: false, error: "Please enter your address." };
  }

  return { ok: true, value: { name, boothNumber, whatsapp, address } };
}

/**
 * Re-encodes any uploaded photo as a small JPEG (max 900px, ~250 KB) so storage
 * stays tiny and nothing but a clean image is ever stored.
 */
export async function processJoinPhoto(input: Buffer): Promise<Buffer> {
  const meta = await sharp(input, { failOn: "error" }).metadata();
  if (!meta.width || !meta.height) {
    throw new Error("Unsupported or corrupted image file.");
  }

  const resized = await sharp(input)
    .rotate()
    .resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true })
    .toBuffer();

  let last: Buffer = resized;
  for (const quality of [82, 74, 66, 58, 50, 42]) {
    last = await sharp(resized).jpeg({ quality, mozjpeg: true }).toBuffer();
    if (last.length <= PHOTO_TARGET_BYTES) break;
  }
  return last;
}
