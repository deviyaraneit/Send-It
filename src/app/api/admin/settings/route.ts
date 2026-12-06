import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getAppSettings, updateAppSettings } from "@/lib/settings";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = await getAppSettings();
  return NextResponse.json({ settings });
}

export async function PUT(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    app_name?: string;
    public_name?: string;
    behind_threshold?: number;
    message_template?: string;
    stop_line?: string;
  };

  if (
    body.message_template !== undefined &&
    !body.message_template.trim()
  ) {
    return NextResponse.json(
      { error: "Message template cannot be empty." },
      { status: 400 }
    );
  }

  const updated = await updateAppSettings({
    app_name: body.app_name,
    public_name: body.public_name,
    behind_threshold:
      body.behind_threshold !== undefined
        ? Number(body.behind_threshold)
        : undefined,
    message_template: body.message_template,
    stop_line: body.stop_line,
  });

  return NextResponse.json({ settings: updated });
}
