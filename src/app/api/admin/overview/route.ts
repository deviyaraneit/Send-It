import { NextResponse } from "next/server";
import { loadOverviewData } from "@/lib/admin-data";
import { isAdminAuthenticated } from "@/lib/auth";

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const { overview } = await loadOverviewData(searchParams.get("date"));
  return NextResponse.json(overview);
}
