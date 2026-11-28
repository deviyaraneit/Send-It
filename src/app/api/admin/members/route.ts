import { NextResponse } from "next/server";
import { loadMembersDirectoryData } from "@/lib/admin-data";
import { isAdminAuthenticated } from "@/lib/auth";
import { getPublicBaseUrl } from "@/lib/env";

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const origin = new URL(request.url).origin;
  const baseUrl = getPublicBaseUrl(origin);
  const members = await loadMembersDirectoryData(baseUrl);
  return NextResponse.json({ members });
}
