import * as XLSX from "xlsx";
import type { VoterRow, WorkerRow } from "./strict-import";

/** Reads the "Workers" and "Voters" sheets into compact rows. */
export function readStrictWorkbook(data: ArrayBuffer | Uint8Array) {
  const book = XLSX.read(data instanceof Uint8Array ? data : new Uint8Array(data), { type: "array" });
  const sheet = (name: string, columns: string[]) => {
    const ws = book.Sheets[name];
    if (!ws) throw new Error(`The file has no "${name}" sheet.`);
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { raw: false, defval: "" });
    const absent = columns.filter((c) => !(c in (rows[0] ?? {})));
    if (absent.length) throw new Error(`"${name}" sheet is missing columns: ${absent.join(", ")}`);
    return rows;
  };
  const text = (v: unknown) => String(v ?? "").trim();

  const workers: WorkerRow[] = sheet("Workers", ["Part No", "Route", "Worker name", "Worker mobile"])
    .filter((r) => Number(r["Part No"]) > 0 && text(r["Worker name"]))
    .map((r) => [Number(r["Part No"]), Number(r["Route"]), text(r["Worker name"]), text(r["Worker mobile"])]);

  const voters: VoterRow[] = sheet("Voters", ["Part No", "Booth Worker (route no.)", "Serial No", "EPIC No", "Name", "Mobile Number"])
    .filter((r) => Number(r["Part No"]) > 0 && text(r["Name"]))
    .map((r) => [
      Number(r["Part No"]),
      Number(r["Booth Worker (route no.)"]),
      Number(r["Serial No"]),
      text(r["EPIC No"]),
      text(r["Name"]),
      text(r["Mobile Number"]),
    ]);

  return { workers, voters };
}
