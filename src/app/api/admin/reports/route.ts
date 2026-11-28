import { NextResponse } from "next/server";
import { loadReportsData } from "@/lib/admin-data";
import { isAdminAuthenticated } from "@/lib/auth";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const reports = await loadReportsData();
  return NextResponse.json({ reports });
}
