import assert from "node:assert/strict";
import test from "node:test";
import { buildMessage, splitBold, stripBold } from "../src/lib/message";

test("**text** is bold on the page and in WhatsApp", () => {
  assert.deepEqual(splitBold("Come **this Sunday** at 10"), ["Come ", "this Sunday", " at 10"]);
  assert.equal(stripBold("**A** and **B**"), "A and B");
  const msg = buildMessage("{caption}", { name: "", member: "", caption: "**Meeting** at 10", image_url: "" });
  assert.equal(msg, "*Meeting* at 10");
});

test("single or unmatched asterisks are left alone", () => {
  for (const text of ["5 * 3", "**not closed", "*one star*"]) {
    assert.deepEqual(splitBold(text), [text]);
  }
});
