// Pipe thermal-expansion coefficients: value hold (calc-pipefit.js).
//
// _PIPE_ALPHA holds the linear coefficient of thermal expansion (per deg F) by
// pipe material, used to size cold-spring gaps and expansion loops. The mutation
// screen (docs/table-mutation-screen.md) found 6 of its 7 numbers held by no
// test. A wrong coefficient mis-sizes the thermal growth.
//
// The expected coefficients are authored from the standard published material
// values, not copied from the code. The table is internal, so each is driven
// through computeColdSpring, which returns alpha_per_f.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeColdSpring } from "../../calc-pipefit.js";

// Standard linear CTE, per deg F.
const ALPHA = {
  copper: 0.0000094,
  steel: 0.0000065,
  ductile_iron: 0.0000062,
  aluminum: 0.0000128,
  pvc: 0.00003,
  cpvc: 0.000034,
  pex: 0.00011,
};

const alphaFor = (material) =>
  computeColdSpring({ material, run_length_ft: 100, install_temp_f: 70, operating_temp_f: 170 }).alpha_per_f;

test("pipe thermal-expansion coefficients match the standard material values", () => {
  for (const [material, a] of Object.entries(ALPHA)) {
    assert.equal(alphaFor(material), a, `${material} alpha`);
  }
});

test("pipe CTE: plastics expand more than metals, and PEX most of all", () => {
  const metals = ["copper", "steel", "ductile_iron", "aluminum"].map(alphaFor);
  const plastics = ["pvc", "cpvc", "pex"].map(alphaFor);
  assert.ok(Math.max(...metals) < Math.min(...plastics), "every metal should expand less than every plastic");
  assert.ok(alphaFor("pex") === Math.max(...plastics), "PEX should have the largest CTE");
});

test("pipe CTE: the metals order ductile iron < steel < copper < aluminum", () => {
  assert.ok(alphaFor("ductile_iron") < alphaFor("steel"), "ductile iron < steel");
  assert.ok(alphaFor("steel") < alphaFor("copper"), "steel < copper");
  assert.ok(alphaFor("copper") < alphaFor("aluminum"), "copper < aluminum");
});
