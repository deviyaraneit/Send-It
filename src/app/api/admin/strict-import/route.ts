import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  planStrictImport,
  type DbMember,
  type DbVoter,
  type VoterRow,
  type WorkerRow,
} from "@/lib/strict-import";
import { fetchAllPaged, getSupabaseAdmin } from "@/lib/supabase";
import { generateMemberToken } from "@/lib/tokens";

export const maxDuration = 300;

const BATCH = 500;

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      workers?: WorkerRow[];
      voters?: VoterRow[];
      apply?: boolean;
    };
    if (!body.workers?.length || !body.voters?.length) {
      return NextResponse.json({ error: "The file has no workers or voters." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const booths = await fetchAllPaged<{ id: string; name: string }>((from, to) =>
      supabase.from("booths").select("id, name").order("id").range(from, to)
    );
    // Only "Booth N - ..." booths take part; others (e.g. Demo Booth) are never touched.
    const boothIdByNumber = new Map<number, string>();
    const boothNumberById = new Map<string, number>();
    for (const b of booths) {
      const match = /^Booth (\d+)\b/.exec(b.name);
      if (match) {
        boothIdByNumber.set(Number(match[1]), b.id);
        boothNumberById.set(b.id, Number(match[1]));
      }
    }
    const missing = [...new Set(body.workers.map((w) => w[0]))].filter((n) => !boothIdByNumber.has(n));
    if (missing.length) {
      return NextResponse.json({ error: `Booths not in the app: ${missing.join(", ")}` }, { status: 400 });
    }

    const members = await fetchAllPaged<{ id: string; booth_id: string; name: string; phone: string }>(
      (from, to) => supabase.from("members").select("id, booth_id, name, phone").order("id").range(from, to)
    );
    const dbMembers: DbMember[] = members
      .filter((m) => boothNumberById.has(m.booth_id))
      .map((m) => ({ id: m.id, booth: boothNumberById.get(m.booth_id)!, name: m.name, phone: m.phone }));
    const inScope = new Set(dbMembers.map((m) => m.id));

    const dbVoters = (
      await fetchAllPaged<DbVoter>((from, to) =>
        supabase
          .from("recipients")
          .select("id, member_id, name, phone, shares_with, epic")
          .order("id")
          .range(from, to)
      )
    ).filter((v) => inScope.has(v.member_id));

    const plan = planStrictImport(body.workers, body.voters, dbMembers, dbVoters, () => crypto.randomUUID());

    if (!body.apply) {
      return NextResponse.json({ summary: plan.summary });
    }

    const backup = await supabase.rpc("backup_before_import");
    if (backup.error) throw new Error(`Backup failed: ${backup.error.message}`);

    for (let i = 0; i < plan.newMembers.length; i += BATCH) {
      const { error } = await supabase.from("members").insert(
        plan.newMembers.slice(i, i + BATCH).map((m) => ({
          id: m.id,
          booth_id: boothIdByNumber.get(m.booth)!,
          name: m.name,
          phone: m.phone,
          token: generateMemberToken(),
        }))
      );
      if (error) throw new Error(error.message);
    }
    // Voters with numbers first: the others reference them.
    for (const rows of [plan.keepers, plan.others]) {
      for (let i = 0; i < rows.length; i += BATCH) {
        const { error } = await supabase.from("recipients").upsert(rows.slice(i, i + BATCH), { onConflict: "id" });
        if (error) throw new Error(error.message);
      }
    }

    return NextResponse.json({ summary: plan.summary, imported: true, backup: backup.data });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Import failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
