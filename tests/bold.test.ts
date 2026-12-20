import assert from "node:assert/strict";
import test from "node:test";
import { buildMessage, splitBold, stripBold } from "../src/lib/message";

test("*text* and **text** are bold on the page", () => {
  assert.deepEqual(splitBold("Come *this Sunday* at 10"), ["Come ", "this Sunday", " at 10"]);
  assert.deepEqual(splitBold("Come **this Sunday** at 10"), ["Come ", "this Sunday", " at 10"]);
  assert.equal(stripBold("*A*, **B** and (*C*)."), "A, B and (C).");
  assert.equal(stripBold("*विकासाचें पर्व*"), "विकासाचें पर्व");
});

test("WhatsApp gets single stars", () => {
  const msg = buildMessage("{caption}", { name: "", member: "", caption: "**Meeting** at *10*", image_url: "" });
  assert.equal(msg, "*Meeting* at *10*");
});

test("stars that are not bold are left alone", () => {
  for (const text of ["5 * 3 * 2", "2*3*4", "**not closed", "* a list item"]) {
    assert.deepEqual(splitBold(text), [text]);
  }
});
