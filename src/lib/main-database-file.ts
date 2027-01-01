import { fixEpic, type MainMember, type MainVoter } from "./main-database";
import { toPhone10 } from "./voter-add";
import { sheetRows, text } from "./voter-add-file";

/** The Poriem main database: a "Members" tab and a "Voters" tab. */
export function readMainDatabase(data: ArrayBuffer): { members: MainMember[]; voters: MainVoter[] } {
  const members = sheetRows(data, "Members", ["Member ID", "Booth No.", "Name", "Contact No."])
    .filter((r) => text(r["Member ID"]) && Number(r["Booth No."]) > 0)
    .map((r): MainMember => [text(r["Member ID"]), Number(r["Booth No."]), text(r["Name"]), toPhone10(r["Contact No."])]);
  const voters = sheetRows(data, "Voters", ["Member ID", "EPIC No.", "Voter Name", "Voter Mobile"])
    .filter((r) => text(r["EPIC No."]))
    .map((r): MainVoter => [text(r["Member ID"]), fixEpic(text(r["EPIC No."])), text(r["Voter Name"]), toPhone10(r["Voter Mobile"])]);
  return { members, voters };
}
