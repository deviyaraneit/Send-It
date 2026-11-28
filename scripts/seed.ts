import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

function loadEnvLocal() {
  for (const file of [".env.local", ".env"]) {
    const full = path.join(process.cwd(), file);
    if (!fs.existsSync(full)) continue;
    const lines = fs.readFileSync(full, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

function getTodayIST(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

async function generateSamplePoster(): Promise<Buffer> {
  const svg = `<svg width="1200" height="1200" xmlns="http://www.w3.org/2000/svg">
    <rect width="1200" height="1200" fill="#0B3D36"/>
    <rect x="64" y="64" width="1072" height="1072" rx="40" fill="#F1F5F3"/>
    <rect x="120" y="140" width="220" height="52" rx="26" fill="#DDF2E6"/>
    <text x="230" y="175" font-family="Arial, sans-serif" font-size="24" font-weight="bold" fill="#0B5F36" text-anchor="middle">NEIGHBOURHOOD UPDATE</text>
    <text x="120" y="340" font-family="Arial, sans-serif" font-size="76" font-weight="bold" fill="#0E2A26">Community</text>
    <text x="120" y="435" font-family="Arial, sans-serif" font-size="76" font-weight="bold" fill="#0E2A26">Town Hall</text>
    <text x="120" y="540" font-family="Arial, sans-serif" font-size="38" fill="#55706A">Sunday • 10:00 AM • Community Hall</text>
    <rect x="120" y="640" width="960" height="2" fill="#D3DED9"/>
    <text x="120" y="740" font-family="Arial, sans-serif" font-size="34" fill="#0E2A26">Share your ward priorities and meet</text>
    <text x="120" y="795" font-family="Arial, sans-serif" font-size="34" fill="#0E2A26">your local booth volunteers in person.</text>
    <rect x="120" y="920" width="380" height="86" rx="43" fill="#138A4E"/>
    <text x="310" y="975" font-family="Arial, sans-serif" font-size="32" font-weight="bold" fill="#FFFFFF" text-anchor="middle">Everyone Welcome</text>
  </svg>`;

  return sharp(Buffer.from(svg))
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer();
}

async function main() {
  loadEnvLocal();
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.");
    process.exit(1);
  }

  const supabase = createClient(url, key, { auth: { persistSession: false } });

  const boothNames = [
    "Booth 101 - Gandhi Nagar",
    "Booth 102 - Nehru Chowk",
    "Booth 103 - Station Road",
  ];

  const memberNames = [
    "Aarav Sharma",
    "Priya Nair",
    "Rohan Verma",
    "Sneha Kulkarni",
    "Vikram Patel",
    "Ananya Iyer",
    "Karthik Reddy",
    "Meera Joshi",
    "Siddharth Rao",
  ];

  const recipientNames = [
    "Ramesh Gupta",
    "Lakshmi Menon",
    "Suresh Yadav",
    "Kavita Deshmukh",
    "Deepak Malhotra",
    "Sunita Nair",
    "Manoj Tiwari",
    "Pooja Bhat",
    "Rajesh Chauhan",
    "Anita D'Souza",
    "José Fernandes",
    "Neha Kapoor",
    "Arjun Sengupta",
    "Divya Krishnan",
    "Harish Shetty",
  ];

  const today = getTodayIST();
  const imageBuffer = await generateSamplePoster();
  const slug = `campaign-${today.replace(/-/g, "")}-${crypto.randomBytes(3).toString("hex")}`;
  const imagePath = `campaigns/${today}/${slug}.jpg`;

  const { error: uploadErr } = await supabase.storage
    .from("campaign-images")
    .upload(imagePath, imageBuffer, {
      contentType: "image/jpeg",
      upsert: true,
    });

  if (uploadErr) {
    throw new Error(`Failed to upload seed image: ${uploadErr.message}`);
  }

  const { data: existingBooths } = await supabase.from("booths").select("id, name");
  const boothMap = new Map((existingBooths ?? []).map((b) => [b.name, b.id]));

  for (const name of boothNames) {
    if (!boothMap.has(name)) {
      const { data, error } = await supabase
        .from("booths")
        .insert({ name })
        .select("id")
        .single();
      if (error) throw error;
      boothMap.set(name, data.id);
    }
  }

  const createdLinks: Array<{ booth: string; member: string; token: string }> = [];

  for (let b = 0; b < 3; b++) {
    const boothName = boothNames[b];
    const boothId = boothMap.get(boothName)!;

    for (let m = 0; m < 3; m++) {
      const idx = b * 3 + m;
      const memberName = memberNames[idx];
      const memberPhone = `919810000${String(idx + 1).padStart(3, "0")}`;

      const { data: existingMember } = await supabase
        .from("members")
        .select("id, token")
        .eq("booth_id", boothId)
        .eq("phone", memberPhone)
        .maybeSingle();

      let memberId = existingMember?.id;
      let token = existingMember?.token;

      if (!memberId) {
        token = crypto.randomBytes(21).toString("base64url");
        const { data, error } = await supabase
          .from("members")
          .insert({
            booth_id: boothId,
            name: memberName,
            phone: memberPhone,
            token,
            active: true,
          })
          .select("id, token")
          .single();
        if (error) throw error;
        memberId = data.id;
        token = data.token;
      }

      createdLinks.push({ booth: boothName, member: memberName, token: token! });

      for (let r = 0; r < 5; r++) {
        const rIdx = idx * 5 + r;
        const rName = recipientNames[rIdx % recipientNames.length];
        const rPhone = `919820000${String(rIdx + 1).padStart(3, "0")}`;

        const { error: recErr } = await supabase.from("recipients").upsert(
          {
            member_id: memberId,
            name: rName,
            phone: rPhone,
            opted_out: false,
          },
          { onConflict: "member_id,phone", ignoreDuplicates: true }
        );
        if (recErr) throw recErr;
      }
    }
  }

  const { data: existingCampaign } = await supabase
    .from("campaigns")
    .select("id")
    .eq("date", today)
    .maybeSingle();

  if (!existingCampaign) {
    const { error: campErr } = await supabase.from("campaigns").insert({
      date: today,
      caption:
        "Good morning! Join our neighbourhood town hall this Sunday at 10 AM at the Community Hall. Looking forward to seeing you there!",
      image_path: imagePath,
      image_slug: slug,
      image_width: 1200,
      image_height: 1200,
      image_mime: "image/jpeg",
    });
    if (campErr) throw campErr;
  }

  console.log(`Seed complete for ${today} (IST).`);
  console.log("Sample member links:");
  for (const link of createdLinks) {
    console.log(`- ${link.booth} | ${link.member}: /m/${link.token}`);
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
