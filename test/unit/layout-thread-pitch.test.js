// Thread pitch / lead: value-pin (calc-layout.js).
//
// computeThreadPitch: inch pitch P = 1/TPI, metric P is the mm value (TPI = 25.4/P); lead = P * starts;
//   sharp-V height = P cos(30) = P sqrt(3)/2. Only the generic sweeps drove it. Values authored from the
//   thread geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThreadPitch as compute } from "../../calc-layout.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Inch 20 TPI, single start: pitch 0.05 in / 1.27 mm, lead 0.05 in", () => {
  const r = compute({ thread_standard: "inch", tpi: 20, starts: 1 });
  assert.ok(near(r.pitch_in, 1 / 20), "P = 1/TPI");
  assert.ok(near(r.pitch_mm, 25.4 / 20), "mm = 25.4/TPI");
  assert.ok(near(r.lead_in, 1 / 20), "lead = pitch on a single start");
  assert.ok(near(r.sharp_v_height_in, (1 / 20) * Math.sqrt(3) / 2), "H = P sqrt(3)/2");
});

test("Metric 2 mm pitch, 2 starts: TPI 12.7, lead 4 mm", () => {
  const r = compute({ thread_standard: "metric", pitch_mm: 2, starts: 2 });
  assert.ok(near(r.pitch_in, 2 / 25.4), "P_in = mm/25.4");
  assert.ok(near(r.tpi, 25.4 / 2), "TPI = 25.4/P");
  assert.ok(near(r.lead_mm, 4), "lead = pitch x starts");
});

test("Guards: non-positive TPI/pitch, non-integer starts", () => {
  assert.ok(compute({ thread_standard: "inch", tpi: 0 }).error, "zero TPI");
  assert.ok(compute({ thread_standard: "metric", pitch_mm: 0 }).error, "zero pitch");
  assert.ok(compute({ thread_standard: "inch", tpi: 20, starts: 1.5 }).error, "non-integer starts");
});
