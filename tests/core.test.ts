import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import * as XLSX from "xlsx";
import { buildCsv } from "../src/lib/csv";
import { parseAndValidateExcel } from "../src/lib/excel-import";
import { processCampaignImage } from "../src/lib/image";
import {
  buildImagePageUrl,
  buildMessage,
  buildWhatsAppLink,
} from "../src/lib/message";
import { maskPhone, normalizePhone } from "../src/lib/phone";
import { getTodayIST, isValidDateString } from "../src/lib/time";
import { generateMemberToken } from "../src/lib/tokens";

test("normalizePhone handles Indian formats and flags invalid numbers", () => {
  assert.deepEqual(normalizePhone("9876543210"), {
    valid: true,
    phone: "919876543210",
  });
  assert.deepEqual(normalizePhone("09876543210"), {
    valid: true,
    phone: "919876543210",
  });
  assert.deepEqual(normalizePhone("+91 98765-43210"), {
    valid: true,
    phone: "919876543210",
  });
  assert.deepEqual(normalizePhone("919876543210"), {
    valid: true,
    phone: "919876543210",
  });
  assert.equal(normalizePhone("12345").valid, false);
  assert.equal(normalizePhone("449876543210").valid, false);
  assert.equal(normalizePhone("").valid, false);
  assert.equal(maskPhone("919876543210"), "91******3210");
});

test("buildMessage and buildWhatsAppLink handle accents, apostrophes, and omit stop_line cleanly", () => {
  const imageUrl = buildImagePageUrl("https://sendit.example.com/", "20261128-ab12");
  assert.equal(imageUrl, "https://sendit.example.com/i/20261128-ab12");

  const msg = buildMessage("Hi {name}, {caption}\n\n{image_url}\n\n{stop_line}", {
    name: "José D'Souza",
    member: "Aarav O'Connor",
    caption: "Join us today! Literal {name} stays safe.",
    image_url: imageUrl,
    stop_line: "",
  });

  assert.equal(
    msg,
    "Hi José D'Souza, Join us today! Literal {name} stays safe.\n\nhttps://sendit.example.com/i/20261128-ab12"
  );

  const link = buildWhatsAppLink("919876543210", msg);
  assert.ok(link.startsWith("https://wa.me/919876543210?text="));
  assert.ok(!link.includes("'"), "Apostrophe should be percent-encoded");

  const parsed = new URL(link);
  assert.equal(parsed.searchParams.get("text"), msg);
});

test("parseAndValidateExcel validates rows, flags duplicates & warnings without blocking", () => {
  const rows = [
    [
      "voting_booth",
      "member_name",
      "member_phone",
      "end_user_name",
      "end_user_number",
    ],
    ["Booth 1", "Aarav", "9876543210", "José D'Souza", "09811112222"],
    ["Booth 1", "Aarav", "9876543210", "Duplicate Joe", "9811112222"],
    ["Booth 2", "Priya", "919876543211", "Shared User", "9811112222"],
    ["Booth 2", "Priya", "919876543211", "Bad Num", "1234"],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  const preview = parseAndValidateExcel(buffer);
  assert.equal(preview.missingHeaders.length, 0);
  assert.equal(preview.summary.boothsCount, 2);
  assert.equal(preview.summary.membersCount, 2);
  assert.equal(preview.summary.validRows, 2);
  assert.equal(preview.summary.duplicateRowsCount, 1);
  assert.equal(preview.summary.invalidRowsCount, 1);
  assert.equal(preview.summary.sharedNumberWarningsCount, 2);
  assert.equal(preview.summary.membersNotFiftyCount, 2);
});

test("processCampaignImage preserves aspect ratio inside 1200x1200 and stays under 300 KB", async () => {
  const widePng = await sharp({
    create: {
      width: 1600,
      height: 900,
      channels: 3,
      background: { r: 11, g: 61, b: 54 },
    },
  })
    .png()
    .toBuffer();

  const processed = await processCampaignImage(widePng);
  assert.equal(processed.mime, "image/jpeg");
  assert.equal(processed.width, 1200);
  assert.equal(processed.height, 675);
  assert.ok(processed.sizeBytes <= 300 * 1024);
});

test("tokens, IST dates, and CSV serializer work as expected", () => {
  const token = generateMemberToken();
  assert.ok(token.length >= 24);

  assert.equal(isValidDateString("2026-11-28"), true);
  assert.equal(isValidDateString("2026-02-30"), false);

  // 2026-11-28 20:00 UTC is 2026-11-29 01:30 IST
  const istNextDay = getTodayIST(new Date("2026-11-28T20:00:00Z"));
  assert.equal(istNextDay, "2026-11-29");

  const csv = buildCsv(["name", "note"], [["Aarav", "=1+1"]]);
  assert.ok(csv.includes("'=1+1"));
});
