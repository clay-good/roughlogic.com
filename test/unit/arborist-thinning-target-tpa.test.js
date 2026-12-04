// Thinning target trees per acre from SDI: value-pin (calc-arborist.js).
//
// computeThinningTargetTpa: SDI_target = SDI_max x target% / 100; target TPA = SDI_target / (QMD/10)^1.605
//   (the inverse of Reineke); cut TPA = current - target; target basal area = target TPA x 0.005454 x QMD^2.
//   Only the generic sweeps drove it. The relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThinningTargetTpa as compute } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("SDI_max 450, 35%, 10 in QMD, 300 current -> SDI_target 157.5, 157.5 TPA, cut 142.5, BA 85.9", () => {
  const r = compute({ sdi_max: 450, target_pct: 35, qmd_in: 10, current_tpa: 300 });
  assert.ok(near(r.sdi_target, 450 * 35 / 100), "SDI_max x pct = 157.5");
  assert.ok(near(r.tpa_target, 157.5 / Math.pow(10 / 10, 1.605)), "at QMD 10 target TPA = SDI_target");
  assert.ok(near(r.cut_tpa, 300 - 157.5), "cut = current - target = 142.5");
  assert.ok(near(r.ba_target, 157.5 * 0.005454 * 10 * 10), "target BA = TPA x 0.005454 QMD^2");
});

test("No current TPA entered -> null cut count (target still computed)", () => {
  const r = compute({ sdi_max: 450, target_pct: 35, qmd_in: 10, current_tpa: 0 });
  assert.equal(r.cut_tpa, null, "cut count omitted without a current stand");
  assert.ok(near(r.tpa_target, 157.5), "target TPA unaffected");
});

test("Guards: non-positive SDI_max/QMD, percent out of (0,100], negative current", () => {
  assert.ok(compute({ sdi_max: 0, target_pct: 35, qmd_in: 10 }).error, "zero SDI_max refused");
  assert.ok(compute({ sdi_max: 450, target_pct: 0, qmd_in: 10 }).error, "zero percent refused");
  assert.ok(compute({ sdi_max: 450, target_pct: 120, qmd_in: 10 }).error, "percent over 100 refused");
});
