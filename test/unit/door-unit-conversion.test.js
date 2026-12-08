// A PLAIN UNIT CONVERSION ANSWERS AT THE DOOR (2026-12-08).
//
// The Unit Converter builds its From and To lists only after a category is
// chosen, so its schema carries neither and no question could fill them:
// "convert 100 psi to bar" and "convert 50 feet to meters" came back NO_MATCH,
// "how many square feet in an acre" NO_VALUES. A question that is nothing but
// a conversion is now read whole into the converter's own keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseConversion } from "../../mcp/conversion-query.mjs";
import { answerQuery } from "../../mcp/catalog.mjs";

test("parseConversion reads the value and both units", () => {
  const cases = [
    ["convert 100 psi to bar", { category: "pressure", value: 100, from: "psi", to: "bar" }],
    ["convert 50 feet to meters", { category: "length", value: 50, from: "ft", to: "m" }],
    ["how many square feet in an acre", { category: "area", value: 1, from: "acre", to: "ft^2" }],
    ["how many feet are in a mile?", { category: "length", value: 1, from: "mi", to: "ft" }],
    ["how many feet is 50 meters", { category: "length", value: 50, from: "m", to: "ft" }],
    ["72°F to celsius", { category: "temperature", value: 72, from: "F", to: "C" }],
    ["convert 1,500 watts to btu/h", { category: "power", value: 1500, from: "W", to: "btu_h" }],
    ["3/8 inch to mm", { category: "length", value: 0.375, from: "in", to: "mm" }],
  ];
  for (const [q, want] of cases) assert.deepEqual(parseConversion(q), want, q);
});

test("parseConversion leaves anything more than a conversion alone", () => {
  for (const q of [
    "how many gallons in a 10 foot round pool 4 feet deep",
    "how many amps is 3000 watts at 240 volts",
    "how many amps is 3000 watts",   // two categories: amps-watts-kva's question
    "tons to btu",                   // no value
    "convert 5 feet to feet",
    "what is the voltage drop on 10 awg copper 150 feet",
  ]) assert.equal(parseConversion(q), null, q);
});

test("door: conversions answer as the Unit Converter with the converted value", async () => {
  const psi = await answerQuery({ query: "convert 100 psi to bar" });
  assert.equal(psi.status, "OK");
  assert.equal(psi.id, "unit-converter");
  assert.ok(Math.abs(psi.result.value - 6.894757) < 1e-5);
  const acre = await answerQuery({ query: "how many square feet in an acre" });
  assert.equal(acre.status, "OK");
  assert.ok(Math.abs(acre.result.value - 43560) < 0.01);
  const ft = await answerQuery({ query: "convert 50 feet to meters" });
  assert.ok(Math.abs(ft.result.value - 15.24) < 1e-9);
});

test("door: amps from watts still goes to amps-watts-kva", async () => {
  const r = await answerQuery({ query: "how many amps is 3000 watts at 240 volts" });
  assert.equal(r.id, "amps-watts-kva");
});
