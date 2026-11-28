import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { parseAndValidateExcel } from "@/lib/excel-import";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload an Excel or CSV file." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const preview = parseAndValidateExcel(buffer);

    return NextResponse.json({
      fileName: file.name,
      missingHeaders: preview.missingHeaders,
      summary: preview.summary,
      invalidRows: preview.invalidRows,
      duplicateRows: preview.duplicateRows,
      sharedNumberWarnings: preview.sharedNumberWarnings,
      memberCountWarnings: preview.memberCountWarnings,
      problemRowsForDownload: preview.problemRowsForDownload,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to parse Excel file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
