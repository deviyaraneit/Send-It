import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { normalizePhone } from "@/lib/phone";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    active?: boolean;
    email?: string | null;
    name?: unknown;
    phone?: unknown;
  };

  const updates: {
    active?: boolean;
    email?: string | null;
    name?: string;
    phone?: string;
  } = {};

  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.replace(/\s+/g, " ").trim() : "";
    // Sign-in username is built from the letters of the name, so it must have some.
    if (name.length > 80 || name.replace(/[^a-z]/gi, "").length < 2) {
      return NextResponse.json(
        { error: "Please enter the member's name in English letters." },
        { status: 400 }
      );
    }
    updates.name = name;
  }

  if (body.phone !== undefined) {
    const phone = normalizePhone(body.phone);
    if (!phone.valid || !/^91[6-9]\d{9}$/.test(phone.phone)) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit mobile number." },
        { status: 400 }
      );
    }
    updates.phone = phone.phone;
  }

  if (typeof body.active === "boolean") {
    updates.active = body.active;
  }

  if (body.email !== undefined) {
    const trimmed = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }
    updates.email = trimmed || null;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid fields provided to update." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("members")
    .update(updates)
    .eq("id", id)
    .select("id, active, email, name, phone")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        {
          error: updates.phone
            ? "Another member in this booth already has that phone number."
            : "That Google email is already assigned to another member.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  return NextResponse.json({ member: data });
}
