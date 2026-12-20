import assert from "node:assert/strict";
import test from "node:test";
import { planStrictImport, type DbMember, type DbVoter, type VoterRow, type WorkerRow } from "../src/lib/strict-import";

const ids = () => {
  let n = 0;
  return () => `new-${++n}`;
};
const members: DbMember[] = [
  { id: "m1", booth: 1, name: "Asha Naik", phone: "919000000001" },
  { id: "m2", booth: 1, name: "Old Member", phone: "919000000002" },
];
const voters: DbVoter[] = [
  { id: "v1", member_id: "m2", name: "Ravi", phone: "919111111111", shares_with: null, epic: null },
];
const workers: WorkerRow[] = [
  [1, 1, "Asha Naik", "9000000001"],
  [1, 2, "New Person", ""],
];
const file: VoterRow[] = [
  [1, 1, 1, "E1", "Sita", "9111111111"],
  [1, 2, 2, "E2", "Ravi", "9111111111"],
  [1, 2, 3, "E3", "Gita", ""],
];

test("keeps the app voter, moves them, and lists family without a number", () => {
  const plan = planStrictImport(workers, file, members, voters, ids());
  assert.equal(plan.newMembers.length, 1);
  assert.equal(plan.newMembers[0].phone, "");
  // The existing record follows the same-named person, so history stays with them.
  const ravi = plan.keepers.find((v) => v.id === "v1");
  assert.equal(ravi?.epic, "E2");
  assert.equal(ravi?.member_id, plan.newMembers[0].id);
  const sita = plan.others.find((v) => v.epic === "E1");
  assert.equal(sita?.phone, null);
  assert.equal(sita?.shares_with, "v1");
  assert.equal(sita?.member_id, plan.newMembers[0].id);
  assert.equal(plan.summary.votersWithNumber, 1);
  assert.equal(plan.summary.votersNumberNeeded, 2);
  assert.deepEqual(plan.summary.membersOnlyInApp, ["Booth 1: Old Member"]);
});

test("running the same file again changes nothing", () => {
  const first = planStrictImport(workers, file, members, voters, ids());
  const db = new Map(voters.map((v) => [v.id, v]));
  for (const row of [...first.keepers, ...first.others]) db.set(row.id, row);
  const after = [...members, ...first.newMembers];
  const second = planStrictImport(workers, file, after, [...db.values()], ids());
  assert.equal(second.newMembers.length, 0);
  assert.equal(second.keepers.length + second.others.length, 0);
});

test("a number added later in the app is not removed by a re-import", () => {
  const first = planStrictImport(workers, file, members, voters, ids());
  const db = [...first.keepers, ...first.others].map((v) =>
    v.epic === "E3" ? { ...v, phone: "919222222222" } : v
  );
  const second = planStrictImport(workers, file, [...members, ...first.newMembers], db, ids());
  assert.equal(second.keepers.length + second.others.length, 0);
});
