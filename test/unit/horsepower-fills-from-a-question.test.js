import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery, inputLabels } from "../../mcp/catalog.mjs";
import { unitFromLabel } from "../../field-units.js";

// 2026-12-09. "hp" has always been a canonical unit, and 29 fields carried it,
// but unitFromLabel only reads the unit out of a parenthetical or a label that
// IS the unit: "Horsepower" and "HP" resolved, while "Rated horsepower" and
// "Motor horsepower" did not. So a question that said "a 5 hp motor" could not
// fill the horsepower field of the tile it reached -- and with hp unclaimed,
// the lone number drifted to another field: "how much does it cost to run a 5
// hp motor" filled hours_per_year with 5.

test("a horsepower in the question fills the horsepower field", async () => {
  const r = await answerQuery({ query: "cost of running a 5 hp motor 4000 hours a year" });
  assert.equal(r.id, "motor-operating-cost", `reached ${r.id}`);
  assert.equal(Number(r.inputs.hp), 5, "the 5 is the horsepower");
  assert.equal(Number(r.inputs.hours_per_year), 4000, "and the 4000 is the hours");
});

test("the horsepower labels that were missing their unit now carry it", async () => {
  for (const [id, key] of [
    ["motor-operating-cost", "hp"],
    ["motor-run-hours-for-budget", "hp"],
    ["motor-efficiency-upgrade-savings", "hp"],
    ["gear-dynamic-tooth-stress", "horsepower"],
    ["pool-pump-speed-savings", "pump_hp"],
  ]) {
    const labels = await inputLabels(id);
    assert.equal(unitFromLabel(labels[key]), "hp", `${id}.${key} is ${JSON.stringify(labels[key])}`);
  }
});

// The limit, empirically. A same-unit pair is NOT forbidden here: 1,727 tiles
// hold two fields of one unit, and for hp alone motor-rms-hp,
// marine-shaft-diameter and gear-reducer-service-factor (four hp fields) all
// pass. But giving a SECOND hp field its unit in these two tiles DID make the
// filler misassign: the worked-example gate filled
// rotary-phase-converter-sizing's 10 and 15 the wrong way round. So the unit
// stays off the second field HERE, on this evidence -- not on a general rule.
// fan-sheave-for-target-cfm is held to the same line because its two hp fields
// use "0 = skip" semantics, where a wrong value changes what is computed, and
// its example carries two distinct values. A blank box beats a wrong number.
// This test is the regression guard for that revert, nothing wider.
test("no tile this change touched has two horsepower fields claiming a number", async () => {
  for (const id of ["rotary-phase-converter-sizing", "fan-sheave-for-target-cfm", "motor-operating-cost", "pool-pump-speed-savings"]) {
    const labels = await inputLabels(id);
    const united = Object.entries(labels).filter(([, l]) => typeof l === "string" && unitFromLabel(l) === "hp");
    assert.ok(united.length <= 1, `${id} has ${united.length} hp-united fields: ${united.map(([k]) => k).join(", ")}`);
  }
});

// A compound unit is not a horsepower: "hp per in3/min" and "CFM per hp" are
// rates, and tagging them hp would let a bare horsepower land in them.
test("hp-per-something fields are not treated as horsepower", async () => {
  for (const [id, key] of [["spindle-power-torque", "unit_power_hp"], ["pneumatic-cylinder-scfm", "cfm_per_hp"], ["air-compressor-cfm-sizing", "cfm_per_hp"]]) {
    const labels = await inputLabels(id);
    assert.notEqual(unitFromLabel(labels[key]), "hp", `${id}.${key} is ${JSON.stringify(labels[key])}`);
  }
});
