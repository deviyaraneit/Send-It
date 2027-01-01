import * as XLSX from "xlsx";
import { toPhone10, type FileMember, type FileVoter } from "./voter-add";

export function sheetRows(data: ArrayBuffer, name: string, columns: string[]) {
  const book = XLSX.read(new Uint8Array(data), { type: "array" });
  const ws = book.Sheets[name];
  if (!ws) throw new Error(`The file has no "${name}" sheet.`);
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { raw: false, defval: "" });
  const absent = columns.filter((c) => !(c in (rows[0] ?? {})));
  if (absent.length) throw new Error(`The "${name}" sheet is missing: ${absent.join(", ")}`);
  return rows;
}
export const text = (v: unknown) => String(v ?? "").trim();

/** A voter sheet with "Voter Assignment" and "Committee Members" tabs. */
export function readNewSheet(data: ArrayBuffer): { members: FileMember[]; voters: FileVoter[] } {
  const members = sheetRows(data, "Committee Members", ["Booth No.", "Sr. No.", "Name", "Contact No."])
    .filter((r) => Number(r["Booth No."]) > 0 && text(r["Name"]))
    .map((r): FileMember => [Number(r["Booth No."]), Number(r["Sr. No."]), text(r["Name"]), toPhone10(r["Contact No."])]);
  const voters = sheetRows(data, "Voter Assignment", ["Booth No.", "Voter name", "Voter mobile", "Voter ID (EPIC)"])
    .filter((r) => Number(r["Booth No."]) > 0 && text(r["Voter ID (EPIC)"]))
    .map((r): FileVoter => [
      Number(r["Booth No."]),
      text(r["Voter ID (EPIC)"]),
      text(r["Voter name"]),
      toPhone10(r["Voter mobile"]),
      text(r["Constituency"]) || "Poriem", // a sheet without the column is all Poriem
    ]);
  return { members, voters };
}

