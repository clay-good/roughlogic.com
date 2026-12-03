// Mold remediation scope by area band (EPA 402-K-01-001 / NYC DOHMH): value-pin (calc-restoration.js).
//
// computeMoldRemediationLevel sets the band at the published thresholds: < 10 ft^2 small,
//   10-100 ft^2 medium, > 100 ft^2 large; HVAC splits at 10 ft^2. Full containment when the band
//   is large, HVAC is involved, or a medium area is on porous material.
// Only the generic sweeps drove it. The 10 and 100 ft^2 band boundaries are authored here from
// the guidelines, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMoldRemediationLevel } from "../../calc-restoration.js";

test("5 ft^2, non-porous: small band, no containment required, N95", () => {
  const r = computeMoldRemediationLevel({ affected_area_ft2: 5 });
  assert.equal(r.band, "small");
  assert.equal(r.level, "Small isolated area (< 10 ft2)");
  assert.match(r.containment, /none required/);
  assert.match(r.ppe_tier, /N95/);
});

test("50 ft^2 on porous material: medium band but full containment (porous trigger)", () => {
  const r = computeMoldRemediationLevel({ affected_area_ft2: 50, porous: true });
  assert.equal(r.band, "medium");
  assert.equal(r.level, "Medium isolated area (10-100 ft2)");
  assert.match(r.containment, /full/, "a porous medium area forces full containment");
  assert.match(r.ppe_tier, /half-face/);
});

test("150 ft^2: large band, full containment, PAPR-tier PPE, IEP and clearance recommended", () => {
  const r = computeMoldRemediationLevel({ affected_area_ft2: 150 });
  assert.equal(r.band, "large");
  assert.equal(r.level, "Large area (> 100 ft2)");
  assert.match(r.containment, /full/);
  assert.match(r.ppe_tier, /PAPR/);
  assert.equal(r.iep_assess, "recommended");
  assert.equal(r.clearance, "recommended");
});

test("HVAC involvement forces the HVAC category and full containment even at 5 ft^2", () => {
  const r = computeMoldRemediationLevel({ affected_area_ft2: 5, hvac_involved: true });
  assert.equal(r.level, "HVAC, small (< 10 ft2)");
  assert.match(r.containment, /full/, "any HVAC job is full containment");
});

test("Band boundaries: 10 ft^2 is medium (not small) and 100 ft^2 is medium (not large)", () => {
  assert.equal(computeMoldRemediationLevel({ affected_area_ft2: 10 }).band, "medium", "10 ft2 is the medium floor");
  assert.equal(computeMoldRemediationLevel({ affected_area_ft2: 9.99 }).band, "small");
  assert.equal(computeMoldRemediationLevel({ affected_area_ft2: 100 }).band, "medium", "100 ft2 is still medium");
  assert.equal(computeMoldRemediationLevel({ affected_area_ft2: 100.01 }).band, "large");
});

test("Guard: a non-positive affected area is refused", () => {
  assert.ok(computeMoldRemediationLevel({ affected_area_ft2: 0 }).error, "zero area refused");
});
