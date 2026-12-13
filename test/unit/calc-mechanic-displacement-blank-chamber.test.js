import { test } from "node:test";
import assert from "node:assert/strict";
import { computeDisplacementCR } from "../../calc-mechanic.js";

// Displacement = pi/4 * bore^2 * stroke * cylinders needs no chamber volume.
test("a blank chamber gives displacement alone; a given one still gives the ratio", () => {
  for (const blank of [undefined, null, ""]) {
    const r = computeDisplacementCR({ bore_in: 4, stroke_in: 3.48, cylinders: 8, chamber_cc: blank });
    assert.ok(Math.abs(r.displacement_in3 - Math.PI / 4 * 16 * 3.48 * 8) < 1e-9);
    assert.equal(r.compression_ratio, null);
    assert.equal(r.requires_premium_octane, null);
  }
  assert.match(computeDisplacementCR({ bore_in: 4, stroke_in: 3.48, cylinders: 8, chamber_cc: 0 }).error, /chamber/i);
  const full = computeDisplacementCR({ bore_in: 4, stroke_in: 3.48, cylinders: 8, chamber_cc: 64, gasket_bore_in: 4.1, gasket_thickness_in: 0.04, deck_clearance_in: 0.005, dome_dish_cc: 0 });
  assert.ok(full.compression_ratio > 9 && full.compression_ratio < 11);
});
