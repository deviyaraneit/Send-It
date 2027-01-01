import crypto from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { planMainDatabase, type MainMember, type MainVoter, type SyncDbVoter } from "@/lib/main-database";
import { fetchAllPaged, getSupabaseAdmin } from "@/lib/supabase";
import { generateMemberToken } from "@/lib/tokens";

export const maxDuration = 300;

const BATCH = 4000;

/** The full lists are larger than the hosting limit, so they are sent compressed (the page unpacks them). */
function packed(data: unknown) {
  return new NextResponse(new Uint8Array(gzipSync(JSON.stringify(data))), {
    headers: { "Content-Type": "application/gzip", "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = JSON.parse(gunzipSync(Buffer.from(await request.arrayBuffer())).toString("utf8")) as {
      members?: MainMember[];
      voters?: MainVoter[];
      useSheetMemberNumbers?: boolean;
      apply?: boolean;
      /** The summary the admin saw. The change is refused if the app has moved on since. */
      seen?: string;
    };
    if (!body.members?.length || !body.voters?.length) {
      return NextResponse.json({ error: "The file has no members or voters." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const [booths, members, allVoters, answers] = await Promise.all([
      fetchAllPaged<{ id: string; name: string }>((a, b) =>
        supabase.from("booths").select("id, name").order("id").range(a, b)
      ),
      fetchAllPaged<{ id: string; booth_id: string; name: string; phone: string | null; active: boolean }>((a, b) =>
        supabase.from("members").select("id, booth_id, name, phone, active").order("id").range(a, b)
      ),
      fetchAllPaged<SyncDbVoter>((a, b) =>
        supabase
          .from("recipients")
          .select("id, member_id, name, phone, epic, constituency, opted_out, shares_with")
          .order("id")
          .range(a, b)
      ),
      fetchAllPaged<{ recipient_id: string }>((a, b) =>
        supabase.from("voter_checks").select("recipient_id").order("recipient_id").range(a, b)
      ),
    ]);

    // Only "Booth N - ..." booths take part; the Demo Booth is never touched.
    const boothId = new Map<number, string>();
    const boothNumber = new Map<string, number>();
    for (const b of booths) {
      const match = /^Booth (\d+)\b/.exec(b.name);
      if (match) {
        boothId.set(Number(match[1]), b.id);
        boothNumber.set(b.id, Number(match[1]));
      }
    }
    const missing = [...new Set(body.members.map((m) => m[1]))].filter((n) => !boothId.has(n));
    if (missing.length) {
      return NextResponse.json({ error: `Booths not in the app: ${missing.join(", ")}` }, { status: 400 });
    }
    const dbMembers = members
      .filter((m) => boothNumber.has(m.booth_id))
      .map((m) => ({ ...m, booth: boothNumber.get(m.booth_id)!, phone: m.phone ?? "" }));
    const inScope = new Set(dbMembers.map((m) => m.id));
    const otherPhones = new Set(
      allVoters.filter((v) => !inScope.has(v.member_id) && v.phone).map((v) => v.phone!.slice(-10))
    );

    const plan = planMainDatabase(
      body.members,
      body.voters,
      dbMembers,
      allVoters.filter((v) => inScope.has(v.member_id)),
      otherPhones,
      Boolean(body.useSheetMemberNumbers),
      () => crypto.randomUUID()
    );
    const removedIds = new Set(plan.removed.map((v) => v.id));
    const answersRemoved = answers.filter((a) => removedIds.has(a.recipient_id)).length;

    if (!body.apply) {
      await Promise.all(
        plan.switchOff.map(async (m) => {
          const { count } = await supabase
            .from("send_events")
            .select("id", { count: "exact", head: true })
            .eq("member_id", m.id)
            .eq("action", "sent");
          m.taps = count ?? 0;
        })
      );
      const { newMembers, switchOff, memberNumberDiffs, nearMatches, movedMembers, removed, moved, lists, summary } = plan;
      return packed({
        newMembers, switchOff, memberNumberDiffs, nearMatches, movedMembers, removed, moved, lists, summary, answersRemoved,
      });
    }

    if (body.seen !== JSON.stringify(plan.summary)) {
      return NextResponse.json(
        { error: "The app's lists changed after this preview. Nothing was changed. Choose the file again for a fresh preview." },
        { status: 409 }
      );
    }

    const run = crypto.randomUUID();
    const phone91 = (p: string) => (p ? `91${p}` : null);
    const parts: Array<[string, unknown[]]> = [
      ["new_member", plan.newMembers.map((m) => ({
        id: m.id, booth_id: boothId.get(m.booth), name: m.name, phone: phone91(m.phone), token: generateMemberToken(),
      }))],
      ["member", plan.memberUpdates.map((m) => ({ id: m.id, booth_id: boothId.get(m.booth), phone: phone91(m.phone) }))],
      ["off", plan.switchOff.map((m) => ({ id: m.id }))],
      ["remove", plan.removed.map((v) => ({ id: v.id }))],
      ["voter", [...plan.changed, ...plan.added]],
    ];
    for (const [kind, items] of parts) {
      for (let i = 0; i < items.length; i += BATCH) {
        const { error } = await supabase.rpc("stage_main_database", {
          p_run: run, p_kind: kind, p_items: items.slice(i, i + BATCH),
        });
        if (error) throw new Error(`Nothing was changed. ${error.message}`);
      }
    }
    const { data, error } = await supabase.rpc("apply_main_database", {
      p_run: run, p_voters: plan.summary.votersAfter, p_removed: plan.removed.length,
    });
    if (error) throw new Error(`Nothing was changed. ${error.message}`);
    return NextResponse.json({ backup: data });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Something went wrong";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
