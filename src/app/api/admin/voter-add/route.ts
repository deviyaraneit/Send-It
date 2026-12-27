import crypto from "node:crypto";
import { gunzipSync } from "node:zlib";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  planVoterAdd,
  type DbMember,
  type DbVoter,
  type FileMember,
  type FileVoter,
} from "@/lib/voter-add";
import { fetchAllPaged, getSupabaseAdmin } from "@/lib/supabase";
import { generateMemberToken } from "@/lib/tokens";

export const maxDuration = 300;

const BATCH = 500;

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const raw = Buffer.from(await request.arrayBuffer());
    const json = request.headers.get("x-gzip") === "1" ? gunzipSync(raw) : raw;
    const body = JSON.parse(json.toString("utf8")) as {
      members?: FileMember[];
      voters?: FileVoter[];
      apply?: boolean;
    };
    if (!body.members?.length || !body.voters?.length) {
      return NextResponse.json({ error: "The sheet has no members or voters." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const booths = await fetchAllPaged<{ id: string; name: string }>((from, to) =>
      supabase.from("booths").select("id, name").order("id").range(from, to)
    );
    // Only "Booth N - ..." booths take part; the Demo Booth is never touched.
    const boothIdByNumber = new Map<number, string>();
    const boothNumberById = new Map<string, number>();
    for (const b of booths) {
      const match = /^Booth (\d+)\b/.exec(b.name);
      if (match) {
        boothIdByNumber.set(Number(match[1]), b.id);
        boothNumberById.set(b.id, Number(match[1]));
      }
    }
    const missing = [...new Set(body.members.map((m) => m[0]))].filter((n) => !boothIdByNumber.has(n));
    if (missing.length) {
      return NextResponse.json({ error: `Booths not in the app: ${missing.join(", ")}` }, { status: 400 });
    }

    const members = await fetchAllPaged<{ id: string; booth_id: string; name: string; phone: string | null; active: boolean }>(
      (from, to) =>
        supabase.from("members").select("id, booth_id, name, phone, active").order("id").range(from, to)
    );
    const dbMembers: DbMember[] = members
      .filter((m) => boothNumberById.has(m.booth_id))
      .map((m) => ({
        id: m.id,
        booth: boothNumberById.get(m.booth_id)!,
        name: m.name,
        phone: m.phone ?? "",
        active: m.active,
      }));
    const inScope = new Set(dbMembers.map((m) => m.id));

    const allVoters = await fetchAllPaged<DbVoter>((from, to) =>
      supabase
        .from("recipients")
        .select("id, member_id, name, phone, epic, opted_out")
        .order("id")
        .range(from, to)
    );
    const dbVoters = allVoters.filter((v) => inScope.has(v.member_id));
    const otherPhones = new Set(
      allVoters.filter((v) => !inScope.has(v.member_id) && v.phone).map((v) => (v.phone as string).slice(-10))
    );

    const plan = planVoterAdd(body.members, body.voters, [], dbMembers, dbVoters, otherPhones, () =>
      crypto.randomUUID()
    );

    if (!body.apply) {
      return NextResponse.json({
        summary: plan.summary,
        phoneDiffs: plan.phoneDiffs,
        blankAdded: plan.blankAdded,
      });
    }

    const backup = await supabase.rpc("backup_before_import");
    if (backup.error) throw new Error(`Backup failed: ${backup.error.message}`);

    for (let i = 0; i < plan.newMembers.length; i += BATCH) {
      const { error } = await supabase.from("members").insert(
        plan.newMembers.slice(i, i + BATCH).map((m) => ({
          id: m.id,
          booth_id: boothIdByNumber.get(m.booth)!,
          name: m.name,
          phone: m.phone ? `91${m.phone}` : null,
          token: generateMemberToken(),
        }))
      );
      if (error) throw new Error(error.message);
    }
    for (let i = 0; i < plan.epicTags.length; i += 3000) {
      const { error } = await supabase.rpc("apply_epic_tags", { tags: plan.epicTags.slice(i, i + 3000) });
      if (error) throw new Error(error.message);
    }
    for (let i = 0; i < plan.newVoters.length; i += BATCH) {
      const { error } = await supabase.from("recipients").insert(plan.newVoters.slice(i, i + BATCH));
      if (error) throw new Error(error.message);
    }

    for (const fill of plan.numberFills) {
      const { error } = await supabase
        .from("recipients")
        .update({ phone: fill.phone, shares_with: null })
        .eq("id", fill.id)
        .is("phone", null);
      if (error) throw new Error(error.message);
    }

    return NextResponse.json({
      summary: plan.summary,
      phoneDiffs: plan.phoneDiffs,
      blankAdded: plan.blankAdded,
      imported: true,
      backup: backup.data,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Something went wrong";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
