import sharp from "sharp";

export interface ProcessedCampaignImage {
  buffer: Buffer;
  width: number;
  height: number;
  mime: "image/jpeg";
  sizeBytes: number;
}

const MAX_BYTES = 300 * 1024; // ~300 KB target for snappy WhatsApp previews
const QUALITY_STEPS = [88, 82, 76, 70, 64, 58, 50, 42, 35];

/**
 * Adapts to the uploaded image's natural aspect ratio (up to 1200x1200)
 * without cropping, and steps JPEG quality down until under ~300 KB.
 */
export async function processCampaignImage(
  inputBuffer: Buffer
): Promise<ProcessedCampaignImage> {
  const base = sharp(inputBuffer, { failOn: "error" }).rotate();
  const metadata = await base.metadata();

  if (!metadata.width || !metadata.height) {
    throw new Error("Unsupported or corrupted image file.");
  }

  const resizedBuffer = await sharp(inputBuffer)
    .rotate()
    .resize({
      width: 1200,
      height: 1200,
      fit: "inside",
      withoutEnlargement: true,
    })
    .toBuffer();

  for (const quality of QUALITY_STEPS) {
    const { data, info } = await sharp(resizedBuffer)
      .jpeg({ quality, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });

    if (data.length <= MAX_BYTES || quality === QUALITY_STEPS[QUALITY_STEPS.length - 1]) {
      if (data.length <= MAX_BYTES) {
        return {
          buffer: data,
          width: info.width,
          height: info.height,
          mime: "image/jpeg",
          sizeBytes: data.length,
        };
      }
    }
  }

  // Fallback for unusually high-detail images: step max dimension down to 960px
  const smallerBuffer = await sharp(inputBuffer)
    .rotate()
    .resize({
      width: 960,
      height: 960,
      fit: "inside",
      withoutEnlargement: true,
    })
    .toBuffer();

  for (const quality of [72, 60, 48, 36]) {
    const { data, info } = await sharp(smallerBuffer)
      .jpeg({ quality, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });

    if (data.length <= MAX_BYTES || quality === 36) {
      return {
        buffer: data,
        width: info.width,
        height: info.height,
        mime: "image/jpeg",
        sizeBytes: data.length,
      };
    }
  }

  throw new Error("Unable to compress image.");
}
