import { test } from "node:test";
import assert from "node:assert/strict";
import { convertUnit } from "../../calc-cross.js";

// The from/to menus are rebuilt when the category changes, so the door
// publishes no option list for them. An agent that switched the category was
// told only "Unknown unit in category area" and had no way to find out what an
// area unit looks like here (2026-12-09). Each list is read from the table the
// compute just looked in, so none can drift from what is accepted.
test("an unknown unit names the units that category holds", () => {
  const area = convertUnit({ category: "area", value: 1, from: "zzz", to: "zzz" });
  assert.match(area.error, /^Unknown unit in category area\. Use one of: /);
  assert.match(area.error, /ft\^2/);
  assert.match(area.error, /hectare/);
  // Different categories list different units.
  const mass = convertUnit({ category: "mass", value: 1, from: "zzz", to: "zzz" });
  assert.match(mass.error, /tonne_metric/);
  assert.doesNotMatch(mass.error, /hectare/);
});

test("an unknown category names the categories", () => {
  const r = convertUnit({ category: "nope", value: 1, from: "ft", to: "m" });
  assert.match(r.error, /^Unknown category\. Use one of: /);
  assert.match(r.error, /length/);
  // Temperature is handled before the table is consulted, so it has to be
  // named explicitly or it would be missing from its own list.
  assert.match(r.error, /temperature/);
});

test("an unknown temperature scale names the four", () => {
  const r = convertUnit({ category: "temperature", value: 1, from: "X", to: "C" });
  assert.equal(r.error, "Unknown temperature unit. Use one of: C, F, K, R.");
  // Both the from and the to unit reach that message.
  assert.equal(convertUnit({ category: "temperature", value: 1, from: "C", to: "X" }).error, r.error);
});

test("the conversions themselves are unchanged", () => {
  assert.equal(convertUnit({ category: "length", value: 100, from: "ft", to: "m" }).value, 30.48);
  assert.equal(convertUnit({ category: "temperature", value: 212, from: "F", to: "C" }).value, 100);
});
