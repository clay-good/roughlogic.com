// A unit used as an adjective hid the noun behind it from the curated phrases.
// "How many amps does a 1500 watt space heater draw" carries the catalog's own
// phrase "how many amps does a space heater draw", but only once the figure and
// its unit come out, so queryIsCuratedAliasFor now reads the question a third
// way: a figure plus a unit WORD dropped where a noun follows it. The same
// reading reaches "a 3 ton heat pump" and "a 20 lb propane tank".
//
// The space-heater phrase also pointed at the wrong calculator: Equipment Power
// Draw counts restoration machines against a breaker and cannot use 1,500 W at
// all. It now points at Ohm's Law, which asks for the voltage rather than
// answering from a 240 V default -- a plug-in heater runs at 120 V, so that
// default would have halved the amps.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("a watt-rated space heater reaches Ohm's Law and asks for the voltage", async () => {
  const r = await answerQuery({ query: "how many amps does a 1500 watt space heater draw" });
  assert.equal(r.id, "ohms-law", `reached ${r.id}`);
  assert.equal(r.status, "MISSING_INPUTS");
  assert.ok(r.missing.some((m) => m.key === "V"), "it should ask for the voltage");
});

test("a ton-rated heat pump reaches the air conditioner energy tile", async () => {
  const r = await answerQuery({ query: "how many watts does a 3 ton heat pump use" });
  assert.equal(r.status, "OK", JSON.stringify(r).slice(0, 200));
  assert.equal(r.id, "ac-energy-use");
  assert.equal(r.inputs.tons, 3);
});

// spec-v2070: a cylinder by its pounds is Fuel Burn Rate's (Propane Run Time
// takes a tank in gallons and a duty cycle).
test("a pound-rated propane tank reaches a propane tile", async () => {
  const r = await answerQuery({ query: "how long will a 20 lb propane tank last on a patio heater" });
  assert.equal(r.id, "fuel-burn-rate", `reached ${r.id}`);
});

test("the unit word is kept when no noun follows it", async () => {
  // "how many amps is a 1500 watt" has nothing after the unit, so the reading
  // must not strip it and leave a question with no load in it at all.
  const r = await answerQuery({ query: "how many amps is 1500 watts at 120 volts" });
  assert.equal(r.status, "OK", JSON.stringify(r).slice(0, 200));
  assert.equal(r.id, "amps-watts-kva");
  assert.equal(r.inputs.watts, 1500);
  assert.equal(r.inputs.volts, 120);
});
