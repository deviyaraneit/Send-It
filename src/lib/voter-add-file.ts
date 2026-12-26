import * as XLSX from "xlsx";
import { toPhone10, type FileMember, type FileVoter, type OldVoter } from "./voter-add";

function sheetRows(data: ArrayBuffer, name: string, columns: string[]) {
  const book = XLSX.read(new Uint8Array(data), { type: "array" });
  const ws = book.Sheets[name];
  if (!ws) throw new Error(`The file has no "${name}" sheet.`);
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { raw: false, defval: "" });
  const absent = columns.filter((c) => !(c in (rows[0] ?? {})));
  if (absent.length) throw new Error(`The "${name}" sheet is missing: ${absent.join(", ")}`);
  return rows;
}
const text = (v: unknown) => String(v ?? "").trim();

/** The new sheet: "Voter Assignment" and "Committee Members". */
export function readNewSheet(data: ArrayBuffer): { members: FileMember[]; voters: FileVoter[] } {
  const members = sheetRows(data, "Committee Members", ["Booth No.", "Sr. No.", "Name", "Contact No."])
    .filter((r) => Number(r["Booth No."]) > 0 && text(r["Name"]))
    .map((r): FileMember => [Number(r["Booth No."]), Number(r["Sr. No."]), text(r["Name"]), toPhone10(r["Contact No."])]);
  const voters = sheetRows(data, "Voter Assignment", ["Booth No.", "Voter name", "Voter mobile", "Voter ID (EPIC)", "Constituency"])
    .filter((r) => Number(r["Booth No."]) > 0 && text(r["Voter ID (EPIC)"]))
    .map((r): FileVoter => [
      Number(r["Booth No."]),
      text(r["Voter ID (EPIC)"]),
      text(r["Voter name"]),
      toPhone10(r["Voter mobile"]),
      text(r["Constituency"]),
    ]);
  return { members, voters };
}

/** The earlier Poriem sheet ("Voters"): only used to find each app voter's voter ID. */
export function readEarlierSheet(data: ArrayBuffer): OldVoter[] {
  const rows = sheetRows(data, "Voters", ["EPIC No", "Name", "Mobile Number"]);
  const withPhone = rows
    .map((r) => [text(r["EPIC No"]), text(r["Name"]), toPhone10(r["Mobile Number"])] as OldVoter)
    .filter((r) => r[0] && r[2]);
  const count = new Map<string, number>();
  for (const r of withPhone) count.set(r[2], (count.get(r[2]) ?? 0) + 1);
  // Names are only needed to tell apart people who share a number.
  return withPhone.map((r) => (count.get(r[2])! > 1 ? r : [r[0], "", r[2]]));
}
