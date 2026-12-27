import { NextResponse } from "next/server";
import { getSessionMemberIds } from "@/lib/member-session";
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase";
import { parseVoterCheck } from "@/lib/voter-check";

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    if (!token || token.length < 24) {
      return NextResponse.json({ error: "Link not found" }, { status: 404 });
    }

    const rate = await enforceRateLimit("member-voters", `${token}:${getClientIp(request)}`, 300, 60);
    if (!rate.allowed) {
      return NextResponse.json({ error: "Too many requests. Please wait a moment and retry." }, { status: 429 });
    }

    const parsed = parseVoterCheck(await request.json().catch(() => null));
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const sessionIds = await getSessionMemberIds();
    if (sessionIds.length === 0) {
      return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const { data: member, error: memberErr } = await supabase
      .from("members")
      .select("id, active")
      .eq("token", token)
      .maybeSingle();
    if (memberErr || !member || !member.active) {
      return NextResponse.json({ error: "Link not found" }, { status: 404 });
    }
    if (!sessionIds.includes(member.id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // The voter must be on this member's own list.
    const { data: voter, error: voterErr } = await supabase
      .from("recipients")
      .select("id")
      .eq("id", parsed.recipientId)
      .eq("member_id", member.id)
      .maybeSingle();
    if (voterErr || !voter) {
      return NextResponse.json({ error: "Voter not found" }, { status: 404 });
    }

    const { error } = await supabase.from("voter_checks").upsert(
      {
        recipient_id: voter.id,
        member_id: member.id,
        from_my_booth: parsed.answer.fromBooth,
        met: parsed.answer.met,
        feedback: parsed.answer.feedback,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "recipient_id" }
    );
    if (error) {
      return NextResponse.json({ error: "Could not save" }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not save" }, { status: 500 });
  }
}
