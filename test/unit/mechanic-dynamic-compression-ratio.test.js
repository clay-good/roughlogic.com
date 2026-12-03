// Dynamic (effective) compression ratio from intake-valve-closing: value-pin (calc-mechanic.js).
//
// computeDynamicCompressionRatio measures compression from where the intake valve closes:
//   clearance volume = (pi/4) bore^2 stroke / (static_CR - 1)
//   piston-from-TDC at IVC by slider-crank: r + L - (r cos0 + sqrt(L^2 - r^2 sin^2 0)),
//     r = stroke/2, 0 = (180 - IVC_ABDC) measured from TDC
//   DCR = (effective + clearance) / clearance
// Only the generic sweeps drove it. The slider-crank piston position and the DCR ratio are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDynamicCompressionRatio } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

function dcrExpect(bore, stroke, rod, scr, ivc) {
  const r = stroke / 2;
  const area = Math.PI / 4 * bore * bore;
  const clearance = area * stroke / (scr - 1);
  const theta = (180 - ivc) * Math.PI / 180;
  const piston = r + rod - (r * Math.cos(theta) + Math.sqrt(rod * rod - r * r * Math.sin(theta) * Math.sin(theta)));
  const eff = area * piston;
  return { clearance, eff, dcr: (eff + clearance) / clearance };
}

test("4.030 bore, 3.75 stroke, 6.0 rod, 10.5 static, 60 ABDC -> 8.69 dynamic CR", () => {
  const r = computeDynamicCompressionRatio({ bore_in: 4.030, stroke_in: 3.75, rod_length_in: 6.0, static_cr: 10.5, ivc_abdc_deg: 60 });
  const e = dcrExpect(4.030, 3.75, 6.0, 10.5, 60);
  assert.ok(near(r.clearance_volume_in3, e.clearance), "clearance = swept / (static CR - 1)");
  assert.ok(near(r.clearance_volume_in3, 5.035094617863797));
  assert.ok(near(r.effective_volume_in3, e.eff), "effective = bore area x piston-from-TDC at IVC");
  assert.ok(near(r.effective_volume_in3, 38.73107711839571));
  assert.ok(near(r.dynamic_cr, e.dcr), "DCR = (effective + clearance) / clearance");
  assert.ok(near(r.dynamic_cr, 8.692224289288104));
  assert.ok(r.dynamic_cr < 10.5, "dynamic is always below static");
});

test("A bigger cam (later IVC) bleeds off charge and drops the dynamic CR", () => {
  const mild = computeDynamicCompressionRatio({ bore_in: 4.030, stroke_in: 3.75, rod_length_in: 6.0, static_cr: 10.5, ivc_abdc_deg: 45 });
  const big = computeDynamicCompressionRatio({ bore_in: 4.030, stroke_in: 3.75, rod_length_in: 6.0, static_cr: 10.5, ivc_abdc_deg: 75 });
  assert.ok(big.dynamic_cr < mild.dynamic_cr, "75 ABDC gives a lower DCR than 45 ABDC on the same short block");
});

test("Clearance volume is set by the static CR alone, independent of the cam", () => {
  const a = computeDynamicCompressionRatio({ bore_in: 4.030, stroke_in: 3.75, rod_length_in: 6.0, static_cr: 10.5, ivc_abdc_deg: 45 });
  const b = computeDynamicCompressionRatio({ bore_in: 4.030, stroke_in: 3.75, rod_length_in: 6.0, static_cr: 10.5, ivc_abdc_deg: 75 });
  assert.ok(near(a.clearance_volume_in3, b.clearance_volume_in3), "the cam moves the effective volume, not the clearance");
});

test("Guards: rod not exceeding the crank radius, static CR at or below 1, IVC out of 0..180", () => {
  assert.ok(computeDynamicCompressionRatio({ bore_in: 4.0, stroke_in: 4.0, rod_length_in: 1.0, static_cr: 10, ivc_abdc_deg: 60 }).error, "rod <= stroke/2 refused");
  assert.ok(computeDynamicCompressionRatio({ bore_in: 4.0, stroke_in: 3.75, rod_length_in: 6.0, static_cr: 1, ivc_abdc_deg: 60 }).error, "static CR = 1 refused");
  assert.ok(computeDynamicCompressionRatio({ bore_in: 4.0, stroke_in: 3.75, rod_length_in: 6.0, static_cr: 10, ivc_abdc_deg: 200 }).error, "IVC > 180 refused");
});
