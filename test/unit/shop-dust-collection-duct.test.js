// Dust-collection duct sizing by minimum conveying velocity: value-pin (calc-shop.js).
//
// computeDustCollectionDuct sizes by continuity, area = CFM / velocity, then picks the
// largest STANDARD duct that still clears the minimum conveying velocity (rounding DOWN,
// because the next size up settles out):
//   branch required dia = sqrt(4 (CFM/Vbranch) / pi) x 12 ; main CFM = simultaneous x CFM
// Only the generic sweeps drove it. The continuity relation, the round-DOWN rule, and the
// 400-CFM/4-in anchor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDustCollectionDuct } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const areaSqft = (dia_in) => Math.PI * (dia_in / 12) * (dia_in / 12) / 4;

test("400 CFM at 4,000 fpm -> 4.28 in required, use 4 in at 4,584 fpm", () => {
  const r = computeDustCollectionDuct({ cfm_per_machine: 400, branch_velocity_fpm: 4000, main_velocity_fpm: 4000, machines: 3, simultaneous: 2 });
  assert.ok(near(r.branch_area_sqft, 400 / 4000), "area = CFM / velocity = 0.1 sqft");
  assert.ok(near(r.branch_diameter_in, Math.sqrt(4 * 0.1 / Math.PI) * 12), "dia = sqrt(4A/pi) x 12");
  assert.ok(near(r.branch_diameter_in, 4.28189787876665), "4.28 in required");
  assert.equal(r.branch_size_in, 4, "rounds DOWN to the 4 in standard size");
  assert.ok(near(r.branch_velocity_actual_fpm, 400 / areaSqft(4)), "actual = CFM / area(4 in)");
  assert.ok(near(r.branch_velocity_actual_fpm, 4583.662361046587), "4,584 fpm, above the minimum");
  assert.equal(r.branch_ok, true);
});

test("Rounding UP to 5 in would drop below the conveying minimum", () => {
  const r = computeDustCollectionDuct({ cfm_per_machine: 400, branch_velocity_fpm: 4000, main_velocity_fpm: 4000, machines: 3, simultaneous: 2 });
  assert.equal(r.branch_up_in, 5, "the next size up is 5 in");
  assert.ok(near(r.branch_up_velocity_fpm, 400 / areaSqft(5)), "5 in velocity = CFM / area(5 in)");
  assert.ok(near(r.branch_up_velocity_fpm, 2933.543911069815), "only 2,934 fpm -> it would settle out");
  assert.ok(r.branch_up_velocity_fpm < 4000, "below the 4,000 fpm minimum");
});

test("The main is sized for the simultaneous gates, not every machine", () => {
  const r = computeDustCollectionDuct({ cfm_per_machine: 400, branch_velocity_fpm: 4000, main_velocity_fpm: 4000, machines: 3, simultaneous: 2 });
  assert.ok(near(r.main_cfm, 2 * 400), "main CFM = simultaneous x per-machine = 800");
  assert.equal(r.main_size_in, 6, "800 CFM -> 6.06 in required -> 6 in");
  assert.ok(near(r.main_velocity_actual_fpm, 800 / areaSqft(6)), "6 in at 4,074 fpm");
  assert.ok(near(r.main_velocity_actual_fpm, 4074.3665431525205));
  assert.ok(near(r.all_open_cfm, 3 * 400), "all-open CFM = machines x per-machine = 1200 (the oversizing assumption)");
  assert.equal(r.main_ok, true);
});

test("Guards: non-positive CFM/velocity, and more open gates than machines, are refused", () => {
  assert.ok(computeDustCollectionDuct({ cfm_per_machine: 0, branch_velocity_fpm: 4000, main_velocity_fpm: 4000, machines: 1, simultaneous: 1 }).error, "zero CFM refused");
  assert.ok(computeDustCollectionDuct({ cfm_per_machine: 400, branch_velocity_fpm: 0, main_velocity_fpm: 4000, machines: 1, simultaneous: 1 }).error, "zero branch velocity refused");
  assert.ok(computeDustCollectionDuct({ cfm_per_machine: 400, branch_velocity_fpm: 4000, main_velocity_fpm: 4000, machines: 2, simultaneous: 3 }).error, "more gates than machines refused");
});
