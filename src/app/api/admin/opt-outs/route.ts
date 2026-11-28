import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { normalizePhone } from "@/lib/phone";
import { fetchAllPaged, getSupabaseAdmin } from "@/lib/supabase";

interface RecipientJoined {
  id: string;
  name: string;
  phone: string;
  opted_out: boolean;
  members:
    | {
        name: string;
        booths: { name: string } | Array<{ name: string }> | null;
      }
    | Array<{
        name: string;
        booths: { name: string } | Array<{ name: string }> | null;
      }>
    | null;
}

function mapRecipientRow(r: RecipientJoined) {
  const m = Array.isArray(r.members) ? r.members[0] : r.members;
  const b = m ? (Array.isArray(m.booths) ? m.booths[0] : m.booths) : null;
  return {
    id: r.id,
    name: r.name,
    phone: r.phone,
    optedOut: r.opted_out,
    memberName: m?.name ?? "",
    boothName: b?.name ?? "",
  };
}

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim();
  const supabase = getSupabaseAdmin();

  const optedOutRows = await fetchAllPaged<RecipientJoined>((from, to) =>
    supabase
      .from("recipients")
      .select("id, name, phone, opted_out, members(name, booths(name))")
      .eq("opted_out", true)
      .order("name", { ascending: true })
      .range(from, to)
  );

  let searchResults: ReturnType<typeof mapRecipientRow>[] = [];
  if (query.length >= 2) {
    const safePattern = `%${query.replace(/[%_]/g, "")}%`;
    const { data, error } = await supabase
      .from("recipients")
      .select("id, name, phone, opted_out, members(name, booths(name))")
      .or(`name.ilike.${safePattern},phone.ilike.${safePattern}`)
      .limit(50);

    if (!error && data) {
      searchResults = (data as RecipientJoined[]).map(mapRecipientRow);
    }
  }

  return NextResponse.json({
    optedOut: optedOutRows.map(mapRecipientRow),
    searchResults,
  });
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: "set" | "bulk_opt_out";
    recipientId?: string;
    optedOut?: boolean;
    numbersText?: string;
  };

  const supabase = getSupabaseAdmin();

  if (body.action === "set") {
    if (!body.recipientId || typeof body.optedOut !== "boolean") {
      return NextResponse.json(
        { error: "recipientId and optedOut are required." },
        { status: 400 }
      );
    }

    const { error } = await supabase
      .from("recipients")
      .update({ opted_out: body.optedOut })
      .eq("id", body.recipientId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  }

  if (body.action === "bulk_opt_out") {
    const rawTokens = (body.numbersText ?? "")
      .split(/[\r\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const validPhones = new Set<string>();
    const invalidInputs: string[] = [];

    for (const token of rawTokens) {
      const res = normalizePhone(token);
      if (res.valid) {
        validPhones.add(res.phone);
      } else {
        invalidInputs.push(token);
      }
    }

    const phoneList = Array.from(validPhones);
    const matchedPhones = new Set<string>();
    let updatedRows = 0;

    for (let i = 0; i < phoneList.length; i += 200) {
      const chunk = phoneList.slice(i, i + 200);
      const { data, error } = await supabase
        .from("recipients")
        .update({ opted_out: true })
        .in("phone", chunk)
        .select("id, phone");

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      for (const row of data ?? []) {
        matchedPhones.add(row.phone);
        updatedRows += 1;
      }
    }

    const unmatchedNumbers = phoneList.filter((p) => !matchedPhones.has(p));

    return NextResponse.json({
      ok: true,
      submittedValidNumbers: phoneList.length,
      matchedNumbers: matchedPhones.size,
      updatedRows,
      unmatchedNumbers,
      invalidInputs,
    });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
