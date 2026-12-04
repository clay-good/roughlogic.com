// Roof snow/ice weight: value-pin (calc-floodfight.js).
//
// computeRoofSnowIceWeight: FEMA P-957 2.2 unit weights (dry 3, settled 12.5, wet 21, ice 57
//   psf per ft of depth); layer psf = depth_in/12 x unit; total compared to the roof design
//   snow load. ASCE 7 7.7.1 density = min(30, 0.13 Pg + 14). Authored from FEMA P-957 / ASCE 7,
//   not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRoofSnowIceWeight as compute } from "../../calc-floodfight.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 in wet snow over 2 in ice, 40 psf design load", () => {
  const r = compute({ layer1_depth_in: 24, layer1_type: "wet", layer2_depth_in: 2, layer2_type: "ice", layer3_depth_in: 0, design_snow_psf: 40 });
  assert.ok(near(r.layer1_psf, 24 / 12 * 21), "2 ft wet x 21 = 42 psf");
  assert.ok(near(r.layer2_psf, 2 / 12 * 57), "2 in ice x 57 = 9.5 psf");
  assert.ok(near(r.total_psf, 42 + 9.5), "51.5 psf");
  assert.ok(near(r.design_ratio, 51.5 / 40), "1.2875 -> over the design load");
  assert.match(r.action, /AT OR OVER/);
});

test("ASCE 7 7.7.1 density = min(30, 0.13 Pg + 14)", () => {
  const r = compute({ layer1_depth_in: 12, layer1_type: "asce7", ground_snow_psf: 50, design_snow_psf: 40 });
  assert.ok(near(r.asce7_weight_pcf, 0.13 * 50 + 14), "0.13 x 50 + 14 = 20.5 psf/ft");
  assert.ok(near(r.layer1_psf, 12 / 12 * 20.5), "1 ft x 20.5 = 20.5 psf");
});

test("a measured unit weight outside 3-21 needs the override", () => {
  const r = compute({ layer1_depth_in: 12, layer1_type: "entered", entered_weight_pcf: 40, design_snow_psf: 40 });
  assert.ok(r.error, "40 psf/ft is outside the FEMA range without the override");
});
