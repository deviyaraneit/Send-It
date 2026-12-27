import assert from "node:assert/strict";
import test from "node:test";
import { effectiveAnswer, isAnswered, parseVoterCheck, toAnswer } from "../src/lib/voter-check";

const recipientId = "11111111-2222-3333-4444-555555555555";

test("meeting and feedback only count when they apply", () => {
  const away = effectiveAnswer({ fromBooth: false, met: true, feedback: "old note" });
  assert.deepEqual(away, { fromBooth: false, met: null, feedback: "" });
  assert.equal(effectiveAnswer({ fromBooth: true, met: false, feedback: "x" }).feedback, "");
  assert.equal(effectiveAnswer({ fromBooth: true, met: true, feedback: "x" }).feedback, "x");
});

test("a voter is checked once the needed questions are answered", () => {
  assert.equal(isAnswered(toAnswer(null)), false);
  assert.equal(isAnswered({ fromBooth: true, met: null, feedback: "" }), false);
  assert.equal(isAnswered({ fromBooth: true, met: false, feedback: "" }), true);
  assert.equal(isAnswered({ fromBooth: false, met: null, feedback: "" }), true);
});

test("saved answers are validated", () => {
  const ok = parseVoterCheck({ recipientId, fromBooth: true, met: true, feedback: "  Will vote  " });
  assert.equal(ok.ok && ok.answer.feedback, "Will vote");
  assert.equal(parseVoterCheck({ recipientId, fromBooth: null, met: null }).ok, false);
  assert.equal(parseVoterCheck({ recipientId: "x", fromBooth: true, met: null }).ok, false);
  assert.equal(parseVoterCheck({ recipientId, fromBooth: true, met: true, feedback: "a".repeat(1001) }).ok, false);
});
