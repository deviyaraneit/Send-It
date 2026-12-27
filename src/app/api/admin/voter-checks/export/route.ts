import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { buildCsv } from "@/lib/csv";
import { fetchAllPaged, getSupabaseAdmin } from "@/lib/supabase";
import { getTodayIST } from "@/lib/time";
import { effectiveAnswer, toAnswer, type VoterCheckRow } from "@/lib/voter-check";

type One<T> = T | T[] | null;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

const yesNo = (v: boolean | null) => (v === null ? "" : v ? "Yes" : "No");

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const rows = await fetchAllPaged<
    VoterCheckRow & {
      updated_at: string;
      recipients: One<{ name: string; epic: string | null; constituency: string | null }>;
      members: One<{ name: string; booths: One<{ name: string }> }>;
    }
  >((from, to) =>
    supabase
      .from("voter_checks")
      .select(
        "from_my_booth, met, feedback, updated_at, recipients(name, epic, constituency), members(name, booths(name))"
      )
      .order("recipient_id", { ascending: true })
      .range(from, to)
  );

  const table = rows.map((r) => {
    const member = one(r.members);
    const voter = one(r.recipients);
    const a = effectiveAnswer(toAnswer(r));
    return [
      one(member?.booths ?? null)?.name ?? "",
      member?.name ?? "",
      voter?.name ?? "",
      voter?.epic ?? "",
      voter?.constituency ?? "Poriem",
      yesNo(a.fromBooth),
      yesNo(a.met),
      a.feedback,
      new Date(r.updated_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
    ];
  });
  table.sort((x, y) => `${x[0]}|${x[1]}|${x[2]}`.localeCompare(`${y[0]}|${y[1]}|${y[2]}`, "en", { numeric: true }));

  const csv = buildCsv(
    ["booth", "member", "voter", "voter_id", "constituency", "from_member_booth", "met_personally", "feedback", "updated"],
    table
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="voter-form-${getTodayIST()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
