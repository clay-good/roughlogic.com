import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { canonicalUnit, convertUnit, unitFromLabel } from "../../field-units.js";

// 2026-12-09. The unit table's coverage was patchy rather than deliberate: kPa
// was a unit but Pa, its own base, was not; A and V were units but mA and kA
// were not; cfm was but scfm was not. Six units are now added to families that
// already existed, which is what makes the conversions well defined.

test("the added spellings resolve", () => {
  for (const [spelling, want] of [["Pa", "pa"], ["pascal", "pa"], ["pascals", "pa"], ["ksf", "ksf"],
                                  ["mA", "ma"], ["milliamp", "ma"], ["kA", "ka"], ["kiloamp", "ka"],
                                  ["micron", "micron"], ["microns", "micron"], ["mil", "mil"], ["mils", "mil"]]) {
    assert.equal(canonicalUnit(spelling), want, spelling);
  }
});

test("each converts correctly inside its family", () => {
  assert.equal(convertUnit(1000, "pa", "kpa"), 1);              // 1 kPa is 1000 Pa
  assert.equal(convertUnit(1, "ksf", "psf"), 1000);             // a kip is 1000 lb
  assert.equal(convertUnit(500, "ma", "a"), 0.5);
  assert.equal(convertUnit(1, "ka", "a"), 1000);
  assert.equal(convertUnit(1000, "micron", "mm"), 1);           // a micron is a thousandth of a mm
  assert.equal(convertUnit(10, "mil", "in"), 0.01);             // a mil is a thousandth of an inch
  assert.ok(Math.abs(convertUnit(1, "pa", "psi") - 0.000145037738) < 1e-15);
});

// A CIRCULAR mil is an AREA and has nothing to do with a mil of thickness.
// motor-vd-starting asks for conductor circular mils, so "mil" must not reach
// it -- it does not, because "cmils" is its own token and the table still
// refuses it. Mohm is left out for the same kind of reason: case-insensitively
// it cannot say whether it means a MILLIohm or a MEGohm.
test("circular mils and Mohm are still refused", () => {
  assert.equal(canonicalUnit("cmil"), null);
  assert.equal(canonicalUnit("cmils"), null);
  assert.equal(canonicalUnit("mohm"), null);
  assert.equal(unitFromLabel("Conductor circular mils (cmils)"), null);
  assert.equal(unitFromLabel("IR at 10 minutes (Mohm)"), null);
});

test("a question naming one of them fills the box", async () => {
  const loop = await answerQuery({ query: "loop signal scaling 12 ma" });
  assert.equal(loop.id, "loop-signal-scaling");
  assert.equal(Number(loop.inputs.signal_ma), 12);

  const zonal = await answerQuery({ query: "zonal pressure diagnostics house to outside 50 pa" });
  assert.equal(zonal.id, "zonal-pressure-diagnostics");
  assert.equal(Number(zonal.inputs.house_pressure_pa), 50);
});

// A rate is not the unit it is built from: "cfm per Pa" is a leakage slope and
// must stay unitless, or a bare pressure could land in it.
test("a per-Pa rate does not read as a pressure", () => {
  assert.equal(unitFromLabel("Building leakage (cfm per Pa, 0 to skip)"), null);
});
