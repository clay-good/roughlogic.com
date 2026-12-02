// ACI 318-19/318-25 headed-bar development: value-pin (calc-concrete.js).
//
// computeRcHeadedBarDevelopment is ACI 318-19 Eq. 25.4.4.2(a):
// ldt = (fy*psi_e*psi_p*psi_o*psi_c / (coef*sqrt(f'c))) * db^1.5, floored at
// max(8*db, 6 in), with coef = 75 (318-19) or 90 (318-25) and psi_c =
// f'c/15000 + 0.6 below 6000 psi (1.0 at or above). Heads are permitted on No.
// 11 and smaller. Only the generic bounds sweeps drove it; no test pinned the
// values. These are the ACI 25.4.4 equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRcHeadedBarDevelopment } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("318-19 ldt = (fy psi_c / (75 sqrt(f'c))) db^1.5", () => {
  const r = computeRcHeadedBarDevelopment({ db_in: 1.0, fy_psi: 60000, fc_psi: 4000, edition: "318-19" });
  const psi_c = 4000 / 15000 + 0.6; // 0.866667
  assert.ok(near(r.psi_c, psi_c), "psi_c = f'c/15000 + 0.6");
  assert.equal(r.coef, 75, "318-19 coefficient 75");
  assert.ok(near(r.ldt_eq_in, (60000 * psi_c / (75 * Math.sqrt(4000))) * 1.0), "ldt_eq formula");
  assert.ok(Math.abs(r.ldt_eq_in - 10.963) < 0.01, `ldt ~10.96 in, got ${r.ldt_eq_in}`);
  assert.equal(r.floor_governs, false, "10.96 in > max(8 db, 6) = 8 in");
  assert.ok(near(r.min_clear_cover_in, 2.0), "cover >= 2 db");
  assert.ok(near(r.min_spacing_in, 3.0), "spacing >= 3 db");
  assert.equal(r.min_bearing_area_ratio, 4, "Abrg >= 4 Ab in 318-19");
});

test("318-25 prints 90 in place of 75, shortening ldt by 75/90", () => {
  const a19 = computeRcHeadedBarDevelopment({ db_in: 1.0, fy_psi: 60000, fc_psi: 4000, edition: "318-19" });
  const a25 = computeRcHeadedBarDevelopment({ db_in: 1.0, fy_psi: 60000, fc_psi: 4000, edition: "318-25" });
  assert.equal(a25.coef, 90, "318-25 coefficient 90");
  assert.ok(near(a25.ldt_eq_in, a19.ldt_eq_in * 75 / 90), "ratio of editions = 75/90");
});

test("ldt scales with db^1.5", () => {
  const a = computeRcHeadedBarDevelopment({ db_in: 1.0, fy_psi: 60000, fc_psi: 4000 });
  const b = computeRcHeadedBarDevelopment({ db_in: 1.41, fy_psi: 60000, fc_psi: 4000 });
  assert.ok(near(b.ldt_eq_in, a.ldt_eq_in * Math.pow(1.41, 1.5)), "No. 11 / No. 8 = 1.41^1.5");
});

test("psi_c saturates to 1.0 at or above 6000 psi", () => {
  const r = computeRcHeadedBarDevelopment({ db_in: 1.0, fy_psi: 60000, fc_psi: 8000 });
  assert.ok(near(r.psi_c, 1.0), "psi_c = 1.0 at high strength");
  assert.ok(near(r.ldt_eq_in, (60000 * 1.0 / (75 * Math.sqrt(8000))) * 1.0), "ldt with psi_c 1.0");
});

test("318-25 with fy > 60,000 psi raises the bearing-area ratio to 6", () => {
  const r = computeRcHeadedBarDevelopment({ db_in: 1.0, fy_psi: 70000, fc_psi: 5800, psi_e: 1.2, edition: "318-25" });
  assert.equal(r.min_bearing_area_ratio, 6, "Abrg >= 6 Ab for high-strength bar in 318-25");
  // documented example: psi_c = 5800/15000 + 0.6 = 0.986667, coef 90
  const psi_c = 5800 / 15000 + 0.6;
  assert.ok(near(r.ldt_eq_in, (70000 * 1.2 * psi_c / (90 * Math.sqrt(5800))) * 1.0), "worked example ldt");
  assert.ok(Math.abs(r.ldt_eq_in - 12.092) < 0.01, `ldt ~12.09 in, got ${r.ldt_eq_in}`);
});

test("Invalid inputs are refused", () => {
  assert.ok(computeRcHeadedBarDevelopment({ db_in: 2.0, fy_psi: 60000, fc_psi: 4000 }).error, "db > 1.41 (No. 11 max)");
  assert.ok(computeRcHeadedBarDevelopment({ db_in: 1.0, fy_psi: 0, fc_psi: 4000 }).error, "fy <= 0");
  assert.ok(computeRcHeadedBarDevelopment({ db_in: 1.0, fy_psi: 60000, fc_psi: 4000, psi_e: 1.1 }).error, "psi_e not 1.0/1.2");
  assert.ok(computeRcHeadedBarDevelopment({ db_in: 1.0, fy_psi: 60000, fc_psi: 4000, edition: "318-14" }).error, "bad edition");
});
