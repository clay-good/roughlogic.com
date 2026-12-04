// Shock approach boundaries (NFPA 70E Table 130.4): value-pin (calc-electrical.js).
//
// computeShockApproachBoundary: table lookup of the limited (movable/fixed) and restricted approach
//   boundaries by AC voltage band; below 50 V no boundary is specified. Authored from NFPA 70E
//   Table 130.4, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeShockApproachBoundary as compute } from "../../calc-electrical.js";

test("151-750 V AC band", () => {
  const r = compute({ nominal_v_ac: "151-750 V" });
  assert.equal(r.limited_movable, "10 ft 0 in");
  assert.equal(r.limited_fixed, "3 ft 6 in");
  assert.equal(r.restricted, "1 ft 0 in");
  assert.equal(r.no_boundary, false);
});

test("751-15,000 V has larger fixed and restricted boundaries", () => {
  const r = compute({ nominal_v_ac: "751-15,000 V" });
  assert.equal(r.limited_fixed, "5 ft 0 in");
  assert.equal(r.restricted, "2 ft 2 in");
});

test("Below 50 V no boundary is specified; a bad band errors", () => {
  assert.equal(compute({ nominal_v_ac: "<50 V" }).no_boundary, true);
  assert.ok(compute({ nominal_v_ac: "42 V" }).error, "band must be a listed value");
});
