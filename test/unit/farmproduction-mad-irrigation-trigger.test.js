// Available-water / MAD irrigation trigger: value-pin (calc-farmproduction.js).
//
// computeMadIrrigationTrigger: TAW = (field capacity - wilting point) x root depth; RAW = MAD x TAW;
//   interval = RAW / ETc (FAO-56 / NRCS Irrigation Guide). Only the generic sweeps drove it. The
//   relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMadIrrigationTrigger as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("FC 0.30, WP 0.12, 24 in roots, MAD 0.5, 0.25 in/day -> TAW 4.32, RAW 2.16, 8.64-day interval", () => {
  const r = compute({ field_capacity: 0.30, wilting_point: 0.12, root_depth_in: 24, mad_fraction: 0.5, etc_in_day: 0.25 });
  assert.ok(near(r.taw_in, (0.30 - 0.12) * 24), "(FC - WP) x depth = 4.32 in");
  assert.ok(near(r.raw_in, 0.5 * 4.32), "MAD x TAW = 2.16 in");
  assert.ok(near(r.irrigation_interval_days, 2.16 / 0.25), "RAW / ETc = 8.64 days");
});

test("Higher crop water use shortens the interval", () => {
  const cool = compute({ field_capacity: 0.30, wilting_point: 0.12, root_depth_in: 24, mad_fraction: 0.5, etc_in_day: 0.20 });
  const hot = compute({ field_capacity: 0.30, wilting_point: 0.12, root_depth_in: 24, mad_fraction: 0.5, etc_in_day: 0.40 });
  assert.ok(near(hot.irrigation_interval_days, cool.irrigation_interval_days / 2), "double the ETc, half the interval");
});

test("Guards: FC out of (0,1), WP not below FC, non-positive depth/ETc, MAD out of (0,1]", () => {
  assert.ok(compute({ field_capacity: 1.5, wilting_point: 0.12, root_depth_in: 24, mad_fraction: 0.5, etc_in_day: 0.25 }).error, "FC > 1 refused");
  assert.ok(compute({ field_capacity: 0.30, wilting_point: 0.35, root_depth_in: 24, mad_fraction: 0.5, etc_in_day: 0.25 }).error, "WP >= FC refused");
  assert.ok(compute({ field_capacity: 0.30, wilting_point: 0.12, root_depth_in: 0, mad_fraction: 0.5, etc_in_day: 0.25 }).error, "zero depth refused");
  assert.ok(compute({ field_capacity: 0.30, wilting_point: 0.12, root_depth_in: 24, mad_fraction: 1.5, etc_in_day: 0.25 }).error, "MAD > 1 refused");
});
