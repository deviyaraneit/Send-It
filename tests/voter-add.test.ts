import assert from "node:assert/strict";
import test from "node:test";
import { planVoterAdd, type DbMember, type DbVoter, type FileMember, type FileVoter, type OldVoter } from "../src/lib/voter-add";

const ids = () => {
  let n = 0;
  return () => `new-${++n}`;
};
const members: DbMember[] = [
  { id: "m1", booth: 1, name: "Asha Naik", phone: "919000000001", active: true },
  { id: "m2", booth: 1, name: "Busy Member", phone: "919000000002", active: true },
  { id: "m3", booth: 1, name: "Left Committee", phone: "919000000003", active: true },
];
const dbVoters: DbVoter[] = [
  { id: "v1", member_id: "m2", name: "Ravi", phone: "919111111111", epic: null, opted_out: false },
  { id: "v2", member_id: "m2", name: "Sunil", phone: "919222222222", epic: null, opted_out: false },
  { id: "v3", member_id: "m3", name: "Old", phone: "919333333333", epic: null, opted_out: false },
];
// The earlier sheet gives each app voter a voter ID.
const earlier: OldVoter[] = [
  ["E1", "", "9111111111"],
  ["E2", "", "9222222222"],
  ["E3", "", "9333333333"],
];
const sheetMembers: FileMember[] = [
  [1, 1, "Asha Naik", "9000000001"],
  [1, 2, "Busy Member", "9000000002"],
  [1, 3, "Brand New", "9000000009"],
  [1, 4, "No Number", ""],
];
const sheetVoters: FileVoter[] = [
  [1, "E1", "Ravi", "9444444444", "Poriem"], // same person, different number: app number kept
  [1, "E2", "Sunil", "9222222222", "Poriem"],
  [1, "E9", "Sita", "9111111111", "Poriem"], // new person, but this number is Ravi's: added without a number
  [1, "E10", "Gita", "9555555555", "Poriem"],
  [1, "E11", "Hari", "9666666666", "Pernem"],
];

test("matches by voter ID, keeps the app's number, adds only new people", () => {
  const plan = planVoterAdd(sheetMembers, sheetVoters, earlier, members, dbVoters, new Set(), ids());
  assert.deepEqual(plan.epicTags.map((t) => t.epic).sort(), ["E1", "E2", "E3"]);
  assert.equal(plan.summary.alreadyInApp, 2);
  assert.deepEqual(plan.phoneDiffs, [{ booth: 1, name: "Ravi", appPhone: "9111111111", sheetPhone: "9444444444" }]);
  assert.equal(plan.summary.newPeople, 3);
  const sita = plan.newVoters.find((v) => v.epic === "E9");
  assert.equal(sita?.phone, null);
  assert.equal(plan.blankAdded.length, 1);
  assert.equal(plan.newVoters.find((v) => v.epic === "E11")?.constituency, "Pernem");
});

test("new people go to the shortest lists, never to members who are not in the sheet", () => {
  const plan = planVoterAdd(sheetMembers, sheetVoters, earlier, members, dbVoters, new Set(), ids());
  assert.equal(plan.newMembers.length, 2); // "Brand New" and "No Number"
  assert.deepEqual(plan.summary.membersAddedNoNumber, ["Booth 1: No Number"]);
  const brandNew = plan.newMembers[0].id;
  const noNumber = plan.newMembers[1].id;
  assert.ok(plan.newVoters.filter((v) => v.phone).every((v) => v.member_id !== noNumber));
  // Asha and the new member are empty, Busy Member has 2: the two with numbers go to the empty ones.
  const withNumber = plan.newVoters.filter((v) => v.phone);
  assert.deepEqual(withNumber.map((v) => v.member_id).sort(), ["m1", brandNew].sort());
  assert.ok(plan.newVoters.every((v) => v.member_id !== "m3"));
  assert.equal(plan.summary.membersNotInSheet, 1);
});

test("running it again adds nothing", () => {
  const first = planVoterAdd(sheetMembers, sheetVoters, earlier, members, dbVoters, new Set(), ids());
  const tagged = dbVoters.map((v) => ({ ...v, epic: first.epicTags.find((t) => t.id === v.id)?.epic ?? v.epic }));
  const added: DbVoter[] = first.newVoters.map((v) => ({ ...v, opted_out: false }));
  const allMembers = [
    ...members,
    ...first.newMembers.map((m) => ({ id: m.id, booth: m.booth, name: m.name, phone: m.phone ? `91${m.phone}` : "", active: true })),
  ];
  const second = planVoterAdd(sheetMembers, sheetVoters, earlier, allMembers, [...tagged, ...added], new Set(), ids());
  assert.equal(second.newMembers.length, 0);
  assert.equal(second.newVoters.length, 0);
  assert.equal(second.epicTags.length, 0);
});

test("a shared number is tagged to the person with the same name", () => {
  const shared: OldVoter[] = [["A", "Ravi", "9111111111"], ["B", "Sita", "9111111111"]];
  const plan = planVoterAdd(sheetMembers, [[1, "A", "Ravi", "9111111111", "Poriem"], [1, "B", "Sita", "", "Poriem"]], shared, members, [dbVoters[0]], new Set(), ids());
  assert.deepEqual(plan.epicTags, [{ id: "v1", epic: "A" }]);
  assert.equal(plan.summary.newPeople, 1); // Sita is a different person
});

test("fills a missing number only when nobody else has it", () => {
  const blanks: DbVoter[] = [
    { id: "v1", member_id: "m2", name: "Ravi", phone: null, epic: "E1", opted_out: false },
    { id: "v2", member_id: "m2", name: "Sunil", phone: null, epic: "E2", opted_out: false },
    { id: "v3", member_id: "m2", name: "Old", phone: "919333333333", epic: "E3", opted_out: false },
  ];
  const sheet: FileVoter[] = [
    [1, "E1", "Ravi", "9444444444", "Poriem"],
    [1, "E2", "Sunil", "9333333333", "Poriem"], // already used by "Old"
  ];
  const plan = planVoterAdd(sheetMembers, sheet, [], members, blanks, new Set(), ids());
  assert.deepEqual(plan.numberFills, [{ id: "v1", phone: "919444444444" }]);
});
