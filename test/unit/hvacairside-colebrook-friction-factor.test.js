// Darcy friction factor (Swamee-Jain / Colebrook): value-pin (calc-hvacairside.js).
//
// computeColebrookFrictionFactor: laminar (Re < 2300) f = 64/Re; turbulent uses the Swamee-Jain fit
//   f = 0.25/[log10(eps/D/3.7 + 5.74/Re^0.9)]^2. Authored from the Darcy-Weisbach / Swamee-Jain
//   relations, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeColebrookFrictionFactor as compute } from "../../calc-hvacairside.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Laminar Re 1000: f = 64/Re, roughness-independent", () => {
  const r = compute({ reynolds: 1000, rel_roughness: 0.01 });
  assert.ok(near(r.f, 64 / 1000), "0.064");
  assert.equal(r.laminar, true);
  assert.match(r.regime, /laminar/);
});

test("Turbulent Re 100000, eps/D 0.0001: Swamee-Jain fit", () => {
  const r = compute({ reynolds: 100000, rel_roughness: 0.0001 });
  const f = 0.25 / Math.pow(Math.log10(0.0001 / 3.7 + 5.74 / Math.pow(100000, 0.9)), 2);
  assert.ok(near(r.f, f), "~0.01845");
  assert.match(r.regime, /turbulent/);
});

test("Guards: roughness above 0.05, nonpositive Reynolds", () => {
  assert.ok(compute({ reynolds: 100000, rel_roughness: 0.06 }).error, "eps/D <= 0.05");
  assert.ok(compute({ reynolds: 0, rel_roughness: 0.001 }).error, "Re > 0");
});
