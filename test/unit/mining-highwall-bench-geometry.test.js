// Highwall bench geometry: value-pin (calc-mining.js).
//
// computeHighwallBenchGeometry: stacking benches flattens the wall though every face is steep.
//   Run per bench = bench height / tan(face angle) + bench width; overall angle = arctan(bench
//   height / run per bench); the bench width for a target overall angle = height / tan(target) -
//   face run. Only the generic sweeps drove it. Values authored from the geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHighwallBenchGeometry as compute } from "../../calc-mining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const rad = (d) => d * Math.PI / 180;

test("40 ft benches, 30 ft wide, 65 deg faces, 5 benches", () => {
  const r = compute({ bench_height_ft: 40, bench_width_ft: 30, face_angle_deg: 65, bench_count: 5, alternative_bench_width_ft: 20, target_overall_angle_deg: 35 });
  const faceRun = 40 / Math.tan(rad(65));
  assert.ok(near(r.face_run_ft, faceRun), "18.65 ft of face run");
  assert.ok(near(r.run_per_bench_ft, faceRun + 30), "48.65 ft run per bench");
  assert.ok(near(r.overall_angle_deg, Math.atan(40 / (faceRun + 30)) * 180 / Math.PI), "39.4 deg overall");
  assert.ok(near(r.total_height_ft, 40 * 5), "200 ft high");
  assert.ok(near(r.total_run_ft, (faceRun + 30) * 5), "243 ft of run");
  assert.ok(near(r.flattening_deg, 65 - r.overall_angle_deg), "25.6 deg flatter than the face");
});

test("Bench width for a target overall angle = height/tan(target) - face run", () => {
  const r = compute({ bench_height_ft: 40, bench_width_ft: 30, face_angle_deg: 65, bench_count: 5, alternative_bench_width_ft: 20, target_overall_angle_deg: 35 });
  const faceRun = 40 / Math.tan(rad(65));
  assert.ok(near(r.width_for_target_ft, 40 / Math.tan(rad(35)) - faceRun), "38.5 ft for 35 deg overall");
  assert.equal(r.target_reachable, true);
  assert.ok(near(r.alternative_overall_angle_deg, Math.atan(40 / (faceRun + 20)) * 180 / Math.PI), "46.0 deg at the 20 ft bench");
});

test("Guards: face angle in (0,90), whole bench count", () => {
  assert.ok(compute({ bench_height_ft: 40, bench_width_ft: 30, face_angle_deg: 90, alternative_bench_width_ft: 20, target_overall_angle_deg: 35 }).error, "face angle below 90");
  assert.ok(compute({ bench_height_ft: 40, bench_width_ft: 30, face_angle_deg: 65, bench_count: 2.5, alternative_bench_width_ft: 20, target_overall_angle_deg: 35 }).error, "bench count whole");
});
