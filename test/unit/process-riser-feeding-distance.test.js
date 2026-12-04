import { test } from "node:test";
import assert from "node:assert/strict";
import { computeRiserFeedingDistance } from "../../calc-process.js";

// End-effect feeding distance of a top riser on a steel section (Carlson/Ou/
// Beckermann, SFSA 2003). Expected values authored from the published rule, NOT
// read from the code:
//   FD/T base = -4.29e-4 (W/T)^4 + 0.0174 (W/T)^3 - 0.266 (W/T)^2 + 1.99 (W/T) + 1.97
//               to W/T = 15, then 9.0 beyond
//   FD = (FD/T base) * (sand * cooling * alloy * superheat multipliers) * T
// Base case = AISI 1025 / furan sand / end effect / 60 C (108 F) superheat, all = 1.0.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = (x) => -4.29e-4 * x ** 4 + 0.0174 * x ** 3 - 0.266 * x ** 2 + 1.99 * x + 1.97;

test("FD/T base polynomial and the all-unit base case (W/T = 2)", () => {
  const r = computeRiserFeedingDistance({ section_thickness_in: 2, section_width_in: 4, sand_mold: "furan", cooling: "end_effect", alloy: "aisi_1025", superheat_f: 108 });
  assert.equal(r.w_over_t, 2);
  assert.ok(near(r.fd_over_t_base, base(2)));
  assert.ok(near(r.fd_over_t_base, 5.018336));
  assert.equal(r.superheat_multiplier, 1); // 108 F = 60 C, exact table point
  assert.equal(r.multiplier_total, 1); // furan x end_effect x 1025 x 60C
  assert.ok(near(r.fd_over_t, 5.018336));
  assert.ok(near(r.fd_in, 5.018336 * 2)); // x T
  assert.ok(near(r.fd_in, 10.036672));
});

test("the Table 2 multipliers scale the base (zircon sand 0.96, end chill 1.19)", () => {
  const r = computeRiserFeedingDistance({ section_thickness_in: 2, section_width_in: 4, sand_mold: "zircon", cooling: "end_chill", alloy: "aisi_1025", superheat_f: 108 });
  assert.ok(near(r.multiplier_total, 0.96 * 1.19));
  assert.ok(near(r.fd_in, base(2) * 0.96 * 1.19 * 2));
});

test("FD/T base flattens to 9.0 beyond W/T = 15", () => {
  const r = computeRiserFeedingDistance({ section_thickness_in: 2, section_width_in: 40, sand_mold: "furan", cooling: "end_effect", alloy: "aisi_1025", superheat_f: 108 });
  assert.equal(r.w_over_t, 20);
  assert.equal(r.fd_over_t_base, 9);
  assert.ok(near(r.fd_in, 9 * 2));
});

test("feeding-length check: SOUND within FD, shrinkage beyond it", () => {
  const sound = computeRiserFeedingDistance({ section_thickness_in: 2, section_width_in: 4, feeding_length_in: 8 });
  assert.equal(sound.sound, true);
  const bad = computeRiserFeedingDistance({ section_thickness_in: 2, section_width_in: 4, feeding_length_in: 11 });
  assert.equal(bad.sound, false); // 11 > 10.04 in FD
});

test("guards: positive thickness/width, W >= T, valid categories", () => {
  assert.ok(computeRiserFeedingDistance({ section_thickness_in: 0, section_width_in: 4 }).error);
  assert.ok(computeRiserFeedingDistance({ section_thickness_in: 4, section_width_in: 2 }).error); // W < T
  assert.ok(computeRiserFeedingDistance({ section_thickness_in: 2, section_width_in: 4, sand_mold: "beach" }).error);
});
