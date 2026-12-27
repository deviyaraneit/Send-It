import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { fetchAllPaged, getSupabaseAdmin } from "@/lib/supabase";
import { getTodayIST, isValidDateString } from "@/lib/time";
import { effectiveAnswer, toAnswer, type VoterCheckRow } from "@/lib/voter-check";
import { validateVoterInput } from "@/lib/voter-input";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const dateParam = searchParams.get("date");
  const date =
    dateParam && isValidDateString(dateParam) ? dateParam : getTodayIST();

  const supabase = getSupabaseAdmin();

  const { data: member, error: memberErr } = await supabase
    .from("members")
    .select("id, name, phone, active, booth_id, booths(name)")
    .eq("id", id)
    .maybeSingle();

  if (memberErr || !member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  const { data: campaign } = await supabase
    .from("campaigns")
    .select("id, date")
    .eq("date", date)
    .maybeSingle();

  const recipients = await fetchAllPaged<{
    id: string;
    name: string;
    phone: string | null;
    opted_out: boolean;
    shares_with: string | null;
    constituency: string | null;
    voter_checks: VoterCheckRow | VoterCheckRow[] | null;
  }>((from, to) =>
    supabase
      .from("recipients")
      .select("id, name, phone, opted_out, shares_with, constituency, voter_checks(from_my_booth, met, feedback)")
      .eq("member_id", id)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to)
  );

  const sentAtMap = new Map<string, string | null>();
  if (campaign && recipients.length > 0) {
    const ids = recipients.map((r) => r.id);
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      const { data: sends } = await supabase
        .from("sends")
        .select("recipient_id, sent_at")
        .eq("campaign_id", campaign.id)
        .in("recipient_id", chunk);
      for (const s of sends ?? []) {
        sentAtMap.set(s.recipient_id, s.sent_at);
      }
    }
  }

  const openMap = new Map<string, { count: number; first: string }>();
  if (campaign && recipients.length > 0) {
    const ids = recipients.map((r) => r.id);
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      const { data: opens } = await supabase
        .from("link_opens")
        .select("recipient_id, opened_at")
        .eq("campaign_id", campaign.id)
        .in("recipient_id", chunk)
        .order("opened_at", { ascending: true });
      for (const o of opens ?? []) {
        const existing = openMap.get(o.recipient_id);
        if (existing) existing.count += 1;
        else openMap.set(o.recipient_id, { count: 1, first: o.opened_at });
      }
    }
  }

  const boothObj = Array.isArray(member.booths)
    ? member.booths[0]
    : (member.booths as { name: string } | null);

  return NextResponse.json({
    date,
    hasCampaign: Boolean(campaign),
    member: {
      id: member.id,
      name: member.name,
      phone: member.phone ?? "",
      active: member.active,
      boothName: boothObj?.name ?? "",
    },
    recipients: recipients.map((r) => ({
      id: r.id,
      name: r.name,
      phone: r.phone,
      optedOut: r.opted_out,
      sharesWith: r.shares_with,
      constituency: r.constituency,
      answer: effectiveAnswer(toAnswer(r.voter_checks)),
      sentAt: sentAtMap.get(r.id) ?? null,
      openedAt: openMap.get(r.id)?.first ?? null,
      openCount: openMap.get(r.id)?.count ?? 0,
    })),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const checked = validateVoterInput(await request.json().catch(() => ({})));
  if (!checked.ok) {
    return NextResponse.json({ error: checked.error }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const row = { member_id: id, name: checked.name, phone: checked.phone };
  let { error } = await supabase.from("recipients").insert(row);

  // Number already used by another voter of this member: keep the name, without a number.
  let sharedWith: string | null = null;
  if (error?.code === "23505" && checked.phone) {
    const { data: keeper } = await supabase
      .from("recipients")
      .select("id, name")
      .eq("member_id", id)
      .eq("phone", checked.phone)
      .maybeSingle();
    if (keeper) {
      sharedWith = keeper.name;
      ({ error } = await supabase
        .from("recipients")
        .insert({ ...row, phone: null, shares_with: keeper.id }));
    }
  }

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "This member already has a voter with that number." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Could not add the voter." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, sharedWith });
}
