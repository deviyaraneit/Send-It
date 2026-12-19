import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { processJoinPhoto, validateJoinInput } from "../src/lib/join";

const good = {
  name: "  Ganu   Vaigankar ",
  booth: "12",
  whatsapp: "+91 98236 83438",
  address: "House 4, Parye, Goa",
};

test("validateJoinInput cleans and accepts a good submission", () => {
  const r = validateJoinInput(good);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.value.name, "Ganu Vaigankar");
    assert.equal(r.value.boothNumber, 12);
    assert.equal(r.value.whatsapp, "9823683438");
  }
});

test("validateJoinInput rejects bad booth, number, name and address", () => {
  assert.equal(validateJoinInput({ ...good, booth: "62" }).ok, false);
  assert.equal(validateJoinInput({ ...good, booth: "0" }).ok, false);
  assert.equal(validateJoinInput({ ...good, whatsapp: "12345" }).ok, false);
  assert.equal(validateJoinInput({ ...good, whatsapp: "5123456789" }).ok, false);
  assert.equal(validateJoinInput({ ...good, name: "A" }).ok, false);
  assert.equal(validateJoinInput({ ...good, address: "x" }).ok, false);
});

test("processJoinPhoto shrinks a large photo to a small JPEG", async () => {
  const big = await sharp({
    create: { width: 4000, height: 3000, channels: 3, background: { r: 200, g: 120, b: 40 } },
  })
    .jpeg({ quality: 95 })
    .toBuffer();
  const out = await processJoinPhoto(big);
  const meta = await sharp(out).metadata();
  assert.equal(meta.format, "jpeg");
  assert.ok(Math.max(meta.width ?? 0, meta.height ?? 0) <= 900);
  assert.ok(out.length <= 250 * 1024);
});

test("processJoinPhoto rejects a non-image file", async () => {
  await assert.rejects(() => processJoinPhoto(Buffer.from("not an image")));
});
