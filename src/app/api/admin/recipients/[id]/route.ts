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
    useSharedNumber?: unknown;
  };

  if (body.useSharedNumber === true) return takeSharedNumber(id);

  let updates: {
    name?: string;
    phone?: string | null;
    opted_out?: boolean;
    shares_with?: null;
  };
  if (body.optedOut === false) {
    updates = { opted_out: false };
  } else {
    const checked = validateVoterInput(body);
    if (!checked.ok) {
      return NextResponse.json({ error: checked.error }, { status: 400 });
    }
    updates = { name: checked.name, phone: checked.phone };
    if (checked.phone) updates.shares_with = null;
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

/** Make this voter the one who receives the family's shared number. */
async function takeSharedNumber(id: string) {
  const supabase = getSupabaseAdmin();
  const { data: voter } = await supabase
    .from("recipients")
    .select("shares_with")
    .eq("id", id)
    .maybeSingle();
  const { data: keeper } = voter?.shares_with
    ? await supabase.from("recipients").select("id, phone").eq("id", voter.shares_with).maybeSingle()
    : { data: null };
  if (!keeper?.phone) {
    return NextResponse.json({ error: "There is no shared number to move." }, { status: 400 });
  }

  // Free the number first: one member cannot hold it twice.
  const freed = await supabase
    .from("recipients")
    .update({ phone: null, shares_with: id })
    .eq("id", keeper.id);
  if (freed.error) return failed();

  const taken = await supabase
    .from("recipients")
    .update({ phone: keeper.phone, shares_with: null })
    .eq("id", id);
  if (taken.error) {
    await supabase.from("recipients").update({ phone: keeper.phone, shares_with: null }).eq("id", keeper.id);
    return failed();
  }
  // Others in the family now point at the new holder.
  await supabase.from("recipients").update({ shares_with: id }).eq("shares_with", keeper.id);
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
