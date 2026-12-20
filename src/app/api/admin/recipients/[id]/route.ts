import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { validateVoterInput } from "@/lib/voter-input";

type Context = { params: Promise<{ id: string }> };

const unauthorized = () => NextResponse.json({ error: "Unauthorized" }, { status: 401 });
const failed = () => NextResponse.json({ error: "Could not save. Please try again." }, { status: 500 });

/** Edit a voter's name/number, or restore a removed voter with { optedOut: false }. */
export async function PATCH(request: Request, context: Context) {
  if (!(await isAdminAuthenticated())) return unauthorized();
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    name?: unknown;
    phone?: unknown;
    optedOut?: unknown;
  };

  let updates: { name?: string; phone?: string; opted_out?: boolean };
  if (body.optedOut === false) {
    updates = { opted_out: false };
  } else {
    const checked = validateVoterInput(body);
    if (!checked.ok) {
      return NextResponse.json({ error: checked.error }, { status: 400 });
    }
    updates = { name: checked.name, phone: checked.phone };
  }

  const { data, error } = await getSupabaseAdmin()
    .from("recipients")
    .update(updates)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error?.code === "23505") {
    return NextResponse.json(
      { error: "This member already has a voter with that number." },
      { status: 409 }
    );
  }
  if (error) return failed();
  if (!data) return NextResponse.json({ error: "Voter not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/**
 * Remove a voter. Deleting cascades to send and link-open history, so a voter
 * who already has history is only hidden (opted out) to keep reports correct.
 */
export async function DELETE(_request: Request, context: Context) {
  if (!(await isAdminAuthenticated())) return unauthorized();
  const { id } = await context.params;
  const supabase = getSupabaseAdmin();

  const checks = await Promise.all(
    ["sends", "send_events", "link_opens"].map((table) =>
      supabase.from(table).select("recipient_id", { count: "exact", head: true }).eq("recipient_id", id)
    )
  );
  if (checks.some((c) => c.error)) return failed();
  const hasHistory = checks.some((c) => (c.count ?? 0) > 0);

  const { error } = hasHistory
    ? await supabase.from("recipients").update({ opted_out: true }).eq("id", id)
    : await supabase.from("recipients").delete().eq("id", id);
  if (error) return failed();
  return NextResponse.json({ ok: true, kept: hasHistory });
}
