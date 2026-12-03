// Infiltration sensible and latent load (ASHRAE air-side): value-pin (calc-hvacservice.js).
//
// computeInfiltrationLoad: sensible Qs = 1.08 x CFM x |dT|, latent Ql = 0.68 x CFM x d-grains,
//   total = Qs + Ql. The 1.08 and 0.68 are sea-level standard-air constants; dT is taken as a
//   magnitude so a cooling-day negative does not subtract. Only the generic sweeps drove it. The
//   two ASHRAE constants are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeInfiltrationLoad } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 cfm, 20 F, 30 grains -> 2160 sensible, 2040 latent, 4200 total", () => {
  const r = computeInfiltrationLoad({ cfm: 100, delta_t_f: 20, delta_gr: 30 });
  assert.ok(near(r.q_sensible, 1.08 * 100 * 20), "Qs = 1.08 CFM dT");
  assert.equal(r.q_sensible, 2160);
  assert.ok(near(r.q_latent, 0.68 * 100 * 30), "Ql = 0.68 CFM d-grains");
  assert.equal(r.q_latent, 2040);
  assert.equal(r.q_total, 4200);
});

test("A negative delta-T is a magnitude (cooling day does not subtract)", () => {
  const warm = computeInfiltrationLoad({ cfm: 100, delta_t_f: 20, delta_gr: 0 });
  const cool = computeInfiltrationLoad({ cfm: 100, delta_t_f: -20, delta_gr: 0 });
  assert.equal(cool.q_sensible, warm.q_sensible, "|dT| used for sensible");
  assert.equal(warm.q_latent, 0, "no grains, latent term drops out");
});

test("Both terms are linear in airflow", () => {
  const base = computeInfiltrationLoad({ cfm: 100, delta_t_f: 20, delta_gr: 30 });
  const dbl = computeInfiltrationLoad({ cfm: 200, delta_t_f: 20, delta_gr: 30 });
  assert.ok(near(dbl.q_total, base.q_total * 2), "twice the infiltration, twice the load");
});

test("Guards: non-positive cfm, negative grains", () => {
  assert.ok(computeInfiltrationLoad({ cfm: 0, delta_t_f: 20 }).error, "zero cfm refused");
  assert.ok(computeInfiltrationLoad({ cfm: 100, delta_t_f: 20, delta_gr: -1 }).error, "negative grains refused");
});
