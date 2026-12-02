// Fluctuating-stress fatigue safety factor: value-pin (calc-machining.js).
//
// computeFatigueSafetyFactor is the infinite-life fatigue factor for a uniaxial
// fluctuating stress (alternating sigma_a, mean sigma_m): modified Goodman
// 1/n = sa/Se + sm/Sut, Soderberg 1/n = sa/Se + sm/Sy (most conservative), Gerber
// n*sa/Se + (n*sm/Sut)^2 = 1 (least conservative), with the Langer first-cycle
// yield line ny = Sy/(sa+sm); the governing factor is the smaller. Only the
// generic bounds sweeps drove it; no test pinned the values. They are the
// Shigley / Juvinall criteria, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFatigueSafetyFactor } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = {
  alternating_stress_psi: 25000, mean_stress_psi: 30000,
  endurance_limit_psi: 40000, ultimate_strength_psi: 100000, yield_strength_psi: 80000,
  criterion: "goodman",
};

test("Modified Goodman 1/n = sa/Se + sm/Sut; Langer ny = Sy/(sa+sm); fatigue governs here", () => {
  const r = computeFatigueSafetyFactor(base);
  assert.ok(near(r.fatigue_n, 1 / (25000 / 40000 + 30000 / 100000)), "Goodman factor");
  assert.ok(Math.abs(r.fatigue_n - 1.0811) < 0.001, `~1.081, got ${r.fatigue_n}`);
  assert.ok(near(r.langer_ny, 80000 / (25000 + 30000)), "Langer line");
  assert.ok(Math.abs(r.langer_ny - 1.4545) < 0.001, `~1.455, got ${r.langer_ny}`);
  assert.ok(near(r.governing_n, Math.min(r.fatigue_n, r.langer_ny)), "governing = smaller");
  assert.equal(r.governs, "fatigue", "fatigue governs at this mean stress");
});

test("Conservatism order at the same stress state: Soderberg < Goodman < Gerber", () => {
  const sod = computeFatigueSafetyFactor({ ...base, criterion: "soderberg" }).fatigue_n;
  const good = computeFatigueSafetyFactor({ ...base, criterion: "goodman" }).fatigue_n;
  const ger = computeFatigueSafetyFactor({ ...base, criterion: "gerber" }).fatigue_n;
  assert.ok(near(sod, 1 / (25000 / 40000 + 30000 / 80000)), "Soderberg uses Sy");
  assert.ok(Math.abs(sod - 1.0) < 1e-9, "Soderberg = 1.0 here");
  assert.ok(sod < good && good < ger, `ordering, got ${sod} ${good} ${ger}`);
});

test("At high mean stress, first-cycle yield (Langer) governs", () => {
  const r = computeFatigueSafetyFactor({ ...base, alternating_stress_psi: 5000, mean_stress_psi: 70000 });
  assert.ok(r.langer_ny < r.fatigue_n, "Langer is the smaller here");
  assert.equal(r.governing_n, r.langer_ny, "governing factor is the Langer line");
  assert.equal(r.governs, "first-cycle yield (Langer)", "Langer governs");
});

test("Fully reversed (sm = 0) gives n = Se/sa for every criterion", () => {
  const rev = { ...base, mean_stress_psi: 0 };
  for (const criterion of ["goodman", "soderberg", "gerber"]) {
    const n = computeFatigueSafetyFactor({ ...rev, criterion }).fatigue_n;
    assert.ok(near(n, 40000 / 25000), `${criterion}: n = Se/sa = 1.6, got ${n}`);
  }
});

test("Invalid inputs are refused", () => {
  assert.ok(computeFatigueSafetyFactor({ ...base, alternating_stress_psi: -1 }).error, "sa < 0");
  assert.ok(computeFatigueSafetyFactor({ ...base, alternating_stress_psi: 0, mean_stress_psi: 0 }).error, "total = 0");
  assert.ok(computeFatigueSafetyFactor({ ...base, endurance_limit_psi: 0 }).error, "Se <= 0");
  assert.ok(computeFatigueSafetyFactor({ ...base, criterion: "sines" }).error, "unknown criterion");
});
