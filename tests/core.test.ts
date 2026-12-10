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
import {
  aggregateReports,
  computeReportSummary,
  type DailyReportInput,
} from "../src/lib/report-buckets";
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

test("aggregateReports groups daily, weekly, and monthly buckets accurately", () => {
  const sample: DailyReportInput[] = [
    {
      campaign_id: "1",
      date: "2026-11-23",
      caption: "Day 1",
      total_active_recipients: 100,
      total_sent: 50,
      completion_percent: 50,
      members_sent_at_least_once: 2,
      members_completed: 1,
      active_members_count: 2,
      send_events_count: 50,
      undo_events_count: 0,
    },
    {
      campaign_id: "2",
      date: "2026-11-28",
      caption: "Day 2",
      total_active_recipients: 100,
      total_sent: 80,
      completion_percent: 80,
      members_sent_at_least_once: 2,
      members_completed: 1,
      active_members_count: 2,
      send_events_count: 82,
      undo_events_count: 2,
    },
    {
      campaign_id: "3",
      date: "2026-12-01",
      caption: "Day 3",
      total_active_recipients: 100,
      total_sent: 100,
      completion_percent: 100,
      members_sent_at_least_once: 2,
      members_completed: 2,
      active_members_count: 2,
      send_events_count: 100,
      undo_events_count: 0,
    },
  ];

  const daily = aggregateReports(sample, "daily");
  assert.equal(daily.length, 3);

  const weekly = aggregateReports(sample, "weekly");
  assert.equal(weekly.length, 2);
  assert.equal(weekly[0].totalSent, 130);
  assert.equal(weekly[0].completionPercent, 65);

  const monthly = aggregateReports(sample, "monthly");
  assert.equal(monthly.length, 2);
  assert.equal(monthly[0].key, "2026-11");
  assert.equal(monthly[1].key, "2026-12");

  const summary = computeReportSummary(sample);
  assert.equal(summary.totalCampaigns, 3);
  assert.equal(summary.totalMessagesSent, 230);
  assert.equal(summary.peakDayDate, "2026-12-01");
  assert.equal(summary.peakDaySent, 100);
});

test("parseAndValidateExcel maps Poriem Booth/Voter columns and member_email", () => {
  const rows = [
    [
      "Booth No.",
      "Village Panchayat (VP)",
      "Assigned Committee Member",
      "Member Contact No.",
      "Member Email",
      "Voter Name",
      "Voter Mobile Number",
    ],
    [
      1,
      "V.P. PARYE",
      "Mayusha Shetye",
      "9673979084",
      "Mayusha@gmail.com",
      "Datta Mandrekar",
      "9822580508",
    ],
    [
      1,
      "V.P. PARYE",
      "Mayusha Shetye",
      "9673979084",
      "Mayusha@gmail.com",
      "Anandi Mandrekar",
      "",
    ],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, "Assigned Voters");
  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  const preview = parseAndValidateExcel(buffer);
  assert.equal(preview.missingHeaders.length, 0);
  assert.equal(preview.summary.boothsCount, 1);
  assert.equal(preview.summary.membersCount, 1);
  assert.equal(preview.summary.validRows, 1);
  assert.equal(preview.summary.invalidRowsCount, 1);
  assert.equal(preview.validRows[0].votingBooth, "Booth 1 - V.P. PARYE");
  assert.equal(preview.validRows[0].memberEmail, "mayusha@gmail.com");
});

test("member login usernames match first+last or full name, ignoring case and symbols", async () => {
  const { usernameMatches, normalizeUsername } = await import("../src/lib/member-login");
  assert.equal(usernameMatches("Kishan Revankar", "kishanrevankar"), true);
  assert.equal(usernameMatches("Kishan Revankar", " Kishan Revankar "), true);
  assert.equal(usernameMatches("Navnath K Gawas", "navnathgawas"), true);
  assert.equal(usernameMatches("Navnath K Gawas", "navnathkgawas"), true);
  assert.equal(usernameMatches("Kishan Revankar", "kishan"), false);
  assert.equal(usernameMatches("Kishan Revankar", ""), false);
  assert.equal(normalizeUsername("Ki-shan_Rev 12"), "kishanrev");
});

test("campaign slugs are readable and safe", async () => {
  const { buildCampaignSlugBase, slugify } = await import("../src/lib/campaign-slug");
  assert.equal(buildCampaignSlugBase("Community Update!", "2026-12-06"), "community-update-6-dec-2026");
  assert.equal(buildCampaignSlugBase("", "2026-01-15"), "update-15-jan-2026");
  assert.equal(buildCampaignSlugBase("नमस्कार", "2026-03-02"), "update-2-mar-2026");
  assert.equal(buildCampaignSlugBase(null, "2026-11-30"), "update-30-nov-2026");
  assert.equal(slugify("Café & Co. — Day 1"), "cafe-and-co-day-1");
});

test("voter links are readable and codes/bots are parsed safely", async () => {
  const { buildVoterLinkUrl, codeFromVoterSegment, isBotUserAgent } = await import("../src/lib/voter-link");
  assert.equal(
    buildVoterLinkUrl("https://www.example.in/", "community-update-6-dec-2026", "Kumar Naik", "ekab8m"),
    "https://www.example.in/i/community-update-6-dec-2026/kumar-ekab8m"
  );
  assert.equal(
    buildVoterLinkUrl("https://x.in", "update-6-dec-2026", "नमस्कार", "ekab8m"),
    "https://x.in/i/update-6-dec-2026/ekab8m"
  );
  assert.equal(codeFromVoterSegment("kumar-ekab8m"), "ekab8m");
  assert.equal(codeFromVoterSegment("ekab8m"), "ekab8m");
  assert.equal(codeFromVoterSegment("kumar-short"), null);
  assert.equal(codeFromVoterSegment("kumar-EKAB1M"), null);
  assert.equal(isBotUserAgent("WhatsApp/2.24.1 A"), true);
  assert.equal(isBotUserAgent("facebookexternalhit/1.1"), true);
  assert.equal(isBotUserAgent(null), true);
  assert.equal(
    isBotUserAgent("Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36"),
    false
  );
});
