// Total cooling-coil load: value-pin (calc-hvacairside.js).
//
// computeCoolingCoilTotalLoad: Q = 4.5 x CFM x (h_ent - h_lvg) Btu/hr (4.5 = 60 min/hr x 0.075
//   lb/ft^3), tons = Q/12000; a leaving enthalpy above entering is heating. Authored from the
//   enthalpy-based coil load, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCoolingCoilTotalLoad as compute } from "../../calc-hvacairside.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2000 cfm, 30 -> 25 Btu/lb enthalpy drop", () => {
  const r = compute({ cfm: 2000, h_ent_btu: 30, h_lvg_btu: 25 });
  assert.ok(near(r.dh, 5), "30 - 25");
  assert.ok(near(r.q_btuh, 4.5 * 2000 * 5), "45,000 Btu/hr");
  assert.ok(near(r.tons, 45000 / 12000), "3.75 tons");
  assert.equal(r.heating, false);
});

test("Leaving enthalpy above entering flags heating (negative Q)", () => {
  const r = compute({ cfm: 2000, h_ent_btu: 25, h_lvg_btu: 30 });
  assert.ok(r.q_btuh < 0, "negative load");
  assert.equal(r.heating, true);
});

test("Guards: nonpositive airflow, missing enthalpy", () => {
  assert.ok(compute({ cfm: 0, h_ent_btu: 30, h_lvg_btu: 25 }).error, "cfm > 0");
  assert.ok(compute({ cfm: 2000, h_ent_btu: "", h_lvg_btu: 25 }).error, "enthalpies required");
});
