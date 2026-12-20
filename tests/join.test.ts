import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import * as XLSX from "xlsx";
import { processJoinPhoto, validateJoinInput } from "../src/lib/join";
import { buildZip, photoFileName, uniqueFileName } from "../src/lib/zip";
import { validateVoterInput } from "../src/lib/voter-input";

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

test("photo file names use name and booth, and the ZIP is readable", () => {
  assert.equal(photoFileName("Ganu / Vaigankar", 12), "Ganu Vaigankar_Booth12.jpg");
  const used = new Set<string>();
  const first = uniqueFileName(photoFileName("A B", 1), used);
  const second = uniqueFileName(photoFileName("A B", 1), used);
  assert.equal(second, "A B_Booth1 (2).jpg");

  const data = new Uint8Array([1, 2, 3, 4]);
  const zip = Buffer.concat(buildZip([{ name: first, data }, { name: second, data }]));
  const cfb = XLSX.CFB.read(zip, { type: "buffer" });
  const entry = XLSX.CFB.find(cfb, second);
  assert.ok(entry);
  assert.deepEqual(Array.from(entry.content as Uint8Array), [1, 2, 3, 4]);
});

test("validateVoterInput cleans names and rejects bad numbers", () => {
  assert.deepEqual(validateVoterInput({ name: " A   B ", phone: "98765 43210" }), { ok: true, name: "A B", phone: "919876543210" });
  assert.equal(validateVoterInput({ name: "", phone: "9876543210" }).ok, false);
  assert.equal(validateVoterInput({ name: "A", phone: "12345" }).ok, false);
  assert.deepEqual(validateVoterInput({ name: "A", phone: " " }), { ok: true, name: "A", phone: null });
});
