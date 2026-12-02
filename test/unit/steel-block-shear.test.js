// AISC J4.3 block shear rupture: value-pin (calc-steel.js).
//
// computeSteelBlockShear is the AISC 360-22 J4.3 block-shear strength:
// Rn = 0.6*Fu*Anv + Ubs*Fu*Ant, capped by 0.6*Fy*Agv + Ubs*Fu*Ant, with the net
// shear area deducting (n-0.5) holes and the net tension area a half hole. Only
// the generic bounds sweeps drove it; no test pinned the values. They are the
// AISC J4.3 equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelBlockShear } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { t_in: 0.5, fy: 36, fu: 58, n: 3, s_in: 3, end_in: 1.5, edge_in: 1.5, dh_in: 0.875, ubs: 1.0 };

test("Shear and tension areas: Lgv, Agv, Anv (n-0.5 holes), Ant (half hole)", () => {
  const r = computeSteelBlockShear(base);
  assert.ok(near(r.lgv, 1.5 + (3 - 1) * 3), "Lgv = end + (n-1) s");
  assert.equal(r.lgv, 7.5, "Lgv = 7.5 in");
  assert.ok(near(r.agv, 7.5 * 0.5), "Agv = Lgv t");
  assert.ok(near(r.anv, (7.5 - (3 - 0.5) * 0.875) * 0.5), "Anv deducts (n-0.5) holes");
  assert.ok(Math.abs(r.anv - 2.65625) < 1e-9, `Anv = 2.65625, got ${r.anv}`);
  assert.ok(near(r.ant, (1.5 - 0.5 * 0.875) * 0.5), "Ant deducts a half hole");
  assert.ok(Math.abs(r.ant - 0.53125) < 1e-9, `Ant = 0.53125, got ${r.ant}`);
});

test("Rn = 0.6 Fu Anv + Ubs Fu Ant, capped by 0.6 Fy Agv + Ubs Fu Ant", () => {
  const r = computeSteelBlockShear(base);
  assert.ok(near(r.rupture, 0.6 * 58 * r.anv + 1.0 * 58 * r.ant), "rupture term");
  assert.ok(Math.abs(r.rupture - 123.25) < 1e-6, `~123.25 kip, got ${r.rupture}`);
  assert.ok(near(r.cap, 0.6 * 36 * r.agv + 1.0 * 58 * r.ant), "yield cap term");
  assert.ok(Math.abs(r.cap - 111.8125) < 1e-6, `~111.81 kip, got ${r.cap}`);
  assert.ok(near(r.rn_kip, Math.min(r.rupture, r.cap)), "Rn = min(rupture, cap)");
  assert.ok(/cap governs/i.test(r.governs), "yield cap governs here");
  assert.ok(near(r.asd_kip, r.rn_kip / 2.0), "ASD Omega 2.00");
  assert.ok(near(r.lrfd_kip, 0.75 * r.rn_kip), "LRFD phi 0.75");
});

test("Ubs = 0.5 halves the tension contribution to both terms", () => {
  const uni = computeSteelBlockShear(base);
  const nonuni = computeSteelBlockShear({ ...base, ubs: 0.5 });
  const tensionTerm = 1.0 * 58 * uni.ant;
  assert.ok(near(nonuni.rupture, uni.rupture - 0.5 * tensionTerm), "rupture tension term halved");
  assert.ok(near(nonuni.cap, uni.cap - 0.5 * tensionTerm), "cap tension term halved");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeSteelBlockShear({ ...base, t_in: 0 }).error, "t <= 0");
  assert.ok(computeSteelBlockShear({ ...base, n: 2.5 }).error, "non-integer bolts");
  assert.ok(computeSteelBlockShear({ ...base, ubs: 0.75 }).error, "Ubs not 0.5/1.0");
  assert.ok(computeSteelBlockShear({ ...base, edge_in: 0.4 }).error, "half hole consumes the tension path");
});
