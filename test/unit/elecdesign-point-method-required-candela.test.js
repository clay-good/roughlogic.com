// Required candela for a target illuminance (IES point method, inverse): value-pin (calc-elecdesign.js).
//
// computePointMethodRequiredCandela: from E = I cos^3(angle)/h^2, I = E_fc h^2 / cos^3(angle), E_fc = lux /
//   10.7639. Only the generic sweeps drove it. The inverse is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePointMethodRequiredCandela as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const FT = 1 / (0.3048 * 0.3048);

test("50 fc, 20 ft mount, 30 deg off nadir -> 30,792 cd (cos^3 in the denominator)", () => {
  const r = compute({ target_illuminance: 50, illuminance_unit: "fc", mount_height_ft: 20, angle_deg: 30 });
  const c = Math.cos(30 * Math.PI / 180);
  assert.ok(near(r.required_cd, 50 * 20 * 20 / (c ** 3)), "E h^2 / cos^3");
  assert.ok(near(r.required_cd, 30792, 1), "pinned ~30,792 cd");
  assert.ok(near(r.e_fc, 50), "fc held");
});

test("A lux target is converted to fc first (lux / 10.764)", () => {
  const r = compute({ target_illuminance: 538.2, illuminance_unit: "lux", mount_height_ft: 14.142135623730951, angle_deg: 0 });
  assert.ok(near(r.e_fc, 538.2 / FT), "lux -> fc");
  assert.ok(near(r.required_cd, (538.2 / FT) * 200 / 1), "~10,000 cd at nadir");
});

test("More off-nadir angle demands sharply more candela for the same footcandles", () => {
  const nadir = compute({ target_illuminance: 50, mount_height_ft: 20, angle_deg: 0 }).required_cd;
  const off = compute({ target_illuminance: 50, mount_height_ft: 20, angle_deg: 30 }).required_cd;
  assert.ok(off > nadir, "cos^3 denominator climbs off-nadir");
});

test("Guards: non-positive target/height, bad unit, angle out of range", () => {
  assert.ok(compute({ target_illuminance: 0, mount_height_ft: 20 }).error, "zero target refused");
  assert.ok(compute({ target_illuminance: 50, illuminance_unit: "candela", mount_height_ft: 20 }).error, "bad unit refused");
  assert.ok(compute({ target_illuminance: 50, mount_height_ft: 20, angle_deg: 90 }).error, "90 deg refused");
});
