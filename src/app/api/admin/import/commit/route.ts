import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { commitImportRows } from "@/lib/excel-commit";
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
        { error: "Please attach the Excel file to confirm import." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const preview = parseAndValidateExcel(buffer);

    if (preview.missingHeaders.length > 0) {
      return NextResponse.json(
        {
          error: `Missing required columns: ${preview.missingHeaders.join(", ")}`,
        },
        { status: 400 }
      );
    }

    if (preview.validRows.length === 0) {
      return NextResponse.json(
        { error: "No valid rows to import." },
        { status: 400 }
      );
    }

    const result = await commitImportRows(preview.validRows);

    return NextResponse.json({
      ok: true,
      summary: preview.summary,
      result,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to import Excel data.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
