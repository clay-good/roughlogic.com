// Runway crosswind and headwind component: value-pin (calc-mechanic.js).
//
// computeCrosswindComponent is the FAA vector resolution:
//   angle = |wind dir - runway heading| folded to 0..180
//   crosswind = speed x sin(angle) ; headwind = speed x cos(angle) (negative = tailwind)
//   the demonstrated-crosswind check uses the GUST, not the steady wind
// Only the generic sweeps drove it. The sin/cos resolution and the gust-vs-steady check are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCrosswindComponent } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Runway 36, wind 030 at 20 gust 30, 12 kt limit -> 10 kt xwind, gust 15 EXCEEDS", () => {
  const r = computeCrosswindComponent({ runway_heading_deg: 360, wind_dir_deg: 30, wind_speed_kt: 20, gust_kt: 30, max_demo_xwind_kt: 12 });
  assert.equal(r.angle_deg, 30, "030 off runway 360 is 30 degrees");
  assert.ok(near(r.crosswind_kt, 20 * Math.sin(30 * Math.PI / 180)), "xwind = speed sin(angle)");
  assert.ok(near(r.crosswind_kt, 10));
  assert.ok(near(r.headwind_kt, 20 * Math.cos(30 * Math.PI / 180)), "headwind = speed cos(angle)");
  assert.ok(near(r.gust_xwind_kt, 30 * Math.sin(30 * Math.PI / 180)), "the gust crosswind is what the limit is checked against");
  assert.ok(near(r.gust_xwind_kt, 15));
  assert.equal(r.exceeds, true, "15 kt gust xwind > 12 kt demonstrated");
  assert.equal(r.tailwind, false);
});

test("The limit is checked against the gust: the steady 10 kt would pass, the 15 kt gust does not", () => {
  const steadyOnly = computeCrosswindComponent({ runway_heading_deg: 360, wind_dir_deg: 30, wind_speed_kt: 20, gust_kt: 0, max_demo_xwind_kt: 12 });
  assert.equal(steadyOnly.exceeds, false, "no gust -> the 10 kt steady xwind is under 12");
  assert.ok(near(steadyOnly.gust_xwind_kt, steadyOnly.crosswind_kt), "with no gust the gust xwind equals the steady xwind");
});

test("A wind more than 90 degrees off the runway is a tailwind", () => {
  const r = computeCrosswindComponent({ runway_heading_deg: 360, wind_dir_deg: 150, wind_speed_kt: 20 });
  assert.equal(r.angle_deg, 150, "150 off, folded stays 150");
  assert.equal(r.tailwind, true, "beyond 90 degrees the headwind component goes negative");
  assert.ok(r.headwind_kt < 0);
});

test("Guards: blank headings, out-of-range angles, and a gust below the steady wind are refused", () => {
  assert.ok(computeCrosswindComponent({ wind_dir_deg: 30, wind_speed_kt: 20 }).error, "blank runway heading refused");
  assert.ok(computeCrosswindComponent({ runway_heading_deg: 360, wind_speed_kt: 20 }).error, "blank wind direction refused");
  assert.ok(computeCrosswindComponent({ runway_heading_deg: 400, wind_dir_deg: 30, wind_speed_kt: 20 }).error, "heading > 360 refused");
  assert.ok(computeCrosswindComponent({ runway_heading_deg: 360, wind_dir_deg: 30, wind_speed_kt: 20, gust_kt: 10 }).error, "gust below steady refused");
});
