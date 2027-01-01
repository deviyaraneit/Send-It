import assert from "node:assert/strict";
import test from "node:test";
import { fixEpic, planMainDatabase, type MainMember, type MainVoter, type SyncDbVoter } from "../src/lib/main-database";

const ids = () => {
  let i = 0;
  return () => `new-${++i}`;
};
const m = (id: string, booth: number, name: string, phone: string) => ({ id, booth, name, phone, active: true });
const v = (id: string, member_id: string, epic: string | null, phone: string | null, extra: Partial<SyncDbVoter> = {}): SyncDbVoter => ({
  id, member_id, name: id, phone, epic, constituency: "Poriem", opted_out: false, shares_with: null, ...extra,
});
const db = [m("a", 1, "Asha Naik", "919000000001"), m("b", 1, "Left Member", "919000000002")];
const list: MainMember[] = [["1-1", 1, "Asha Naik", "9000000001"], ["1-2", 1, "New Person", "9000000001"]];
const run = (voters: MainVoter[], app: SyncDbVoter[], members = list, dbm = db, sheet = false, other = new Set<string>()) =>
  planMainDatabase(members, voters, dbm, app, other, sheet, ids());

test("keeps the file's voters, moves them and removes everyone else", () => {
  const p = run(
    [["1-1", "E1", "x", ""], ["1-2", "E2", "y", ""]],
    [v("x", "a", "E1", "919111111111"), v("y", "b", "E2", "919222222222"), v("z", "b", "E3", null, { constituency: "Pernem" }), v("q", "b", "E4", null), v("w", "b", null, null)]
  );
  assert.deepEqual(p.changed.map((c) => [c.id, c.member_id, c.phone]), [["y", "new-1", "919222222222"]]);
  assert.deepEqual(p.removed.map((r) => r.reason), ["Other constituency", "Not on the Nov 2026 roll", "No voter ID"]);
  assert.deepEqual(p.switchOff.map((x) => x.id), ["b"]);
  assert.equal(p.summary.votersAfter, 2);
});

test("a number goes to one voter only, and the app's holder keeps it", () => {
  const p = run(
    [["1-1", "E1", "x", "9222222222"], ["1-2", "E2", "y", "9222222222"], ["1-2", "E5", "n", "9333333333"]],
    [v("x", "a", "E1", null), v("y", "a", "E2", "919222222222")]
  );
  const x = p.changed.find((c) => c.id === "x");
  assert.equal(x?.phone, null);
  assert.equal(x?.shares_with, "y");
  assert.equal(p.changed.find((c) => c.id === "y")?.phone, "919222222222");
  assert.equal(p.added[0].phone, "919333333333");
});

test("numbers of people who opted out, or of the demo booth, are not given to a relative", () => {
  const p = run(
    [["1-1", "E1", "x", "9222222222"], ["1-1", "E2", "y", "9444444444"]],
    [v("x", "a", "E1", null), v("y", "a", "E2", null), v("gone", "b", "E9", "919222222222", { opted_out: true })],
    list, db, false, new Set(["9444444444"])
  );
  assert.equal(p.summary.withNumberAfter, 0);
});

test("members: shared phones stay two people, small spelling changes stay one", () => {
  const dbm = [...db, m("d", 33, "Digesh Dessai", "919000000033"), m("s1", 8, "Sanjana Rupesh Sawant", ""), m("s2", 8, "Sanjana R Sawant", "919000000008")];
  const members: MainMember[] = [...list, ["33-1", 33, "Digesh Desai", "9000000034"], ["8-1", 8, "Sanjana Rupesh Sawant", ""]];
  const p = run([["33-1", "E1", "x", ""]], [], members, dbm);
  assert.deepEqual(p.newMembers.map((x) => x.name), ["New Person"]);
  assert.deepEqual(p.switchOff.map((x) => x.id), ["b", "s1"]); // the copy with a number is kept
  assert.deepEqual(p.switchOff.map((x) => x.secondCopy), [false, true]);
  assert.equal(p.memberUpdates.length, 0);
  assert.equal(run([["33-1", "E1", "x", ""]], [], members, dbm, true).memberUpdates[0].phone, "9000000034");
});

test("mistyped voter IDs match, and a broken file is refused", () => {
  assert.equal(fixEpic("YPSO318196"), "YPS0318196");
  const p = run([["1-1", "YPS0318196", "x", ""]], [v("x", "a", "YPSO318196", null)]);
  assert.equal(p.changed[0].epic, "YPS0318196");
  assert.equal(p.removed.length, 0);
  assert.throws(() => run([["9-9", "E1", "x", ""]], []), /not in the Members sheet/);
  assert.throws(() => run([["1-1", "E1", "x", ""], ["1-2", "E1", "x", ""]], []), /twice/);
});
