// A NAME THAT OPENS WITH A QUESTION DOES NOT CAPTURE EVERY QUESTION (2026-12-08).
//
// nameThenOwnFields accepts a question that opens with the first two words of
// a calculator's name when the rest is that calculator's own field words,
// units and numbers. "How Many People a Boat Can Carry" opens with "how many",
// and "how many amps is 3000 watts at 240 volts" is otherwise only units and
// numbers, so the boat capacity tile took the question from amps-watts-kva,
// which the ranker put first. A partial name now has to share two words that
// are not question words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("door: 'how many amps is 3000 watts at 240 volts' answers as amps-watts-kva", async () => {
  const r = await answerQuery({ query: "how many amps is 3000 watts at 240 volts" });
  assert.equal(r.id, "amps-watts-kva");
  assert.equal(Number(r.inputs.watts), 3000);
});

test("door: the question-named tiles still answer to their own names", async () => {
  const boat = await answerQuery({ query: "How Many People a Boat Can Carry (33 CFR 183.41), maximum weight capacity 1100 lb" });
  assert.equal(boat.id, "boat-persons-capacity");
  const hw = await answerQuery({ query: "how long hot water lasts in a shower" });
  assert.equal(hw.id, "shower-hot-water-time");
  assert.notEqual(hw.status, "NO_MATCH");
});
