// spec-v2011 horizon-distance: value pins authored from Bowditch (NGA Pub. 9)
// Table 12, D = 1.17 sqrt(h) nmi with h in feet, and the geometric
// sqrt(2 R h + h^2) on a 6,371 km sphere -- not read back from the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeHorizonDistance as compute } from "../../calc-marineaviation.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("Bowditch: 1.17 sqrt(h) nmi, so 100 ft sees 11.7 nmi and 25 ft sees 5.85", () => {
  near(compute({ eye_height_ft: 100 }).horizon_nmi, 11.7, 1e-9, "100 ft");
  near(compute({ eye_height_ft: 25 }).horizon_nmi, 5.85, 1e-9, "25 ft");
  near(compute({ eye_height_ft: 100 }).horizon_km, 11.7 * 1.852, 1e-9, "km");
});

test("geometric horizon from 6 ft is about 3.0 statute miles (1.2247 sqrt(h))", () => {
  // sqrt(2 x 20,902,231 ft x 6 ft) = 15,837.5 ft = 3.000 mi
  near(compute({ eye_height_ft: 6 }).geometric_mi, 3.0, 0.001, "6 ft");
  // refraction carries the line of sight past the geometric horizon
  const r = compute({ eye_height_ft: 6 });
  assert.ok(r.horizon_mi > r.geometric_mi);
});

test("geographic range adds the object's horizon: 6 ft eye, 100 ft light", () => {
  const r = compute({ eye_height_ft: 6, target_height_ft: 100 });
  near(r.target_horizon_nmi, 11.7, 1e-9, "light");
  near(r.range_nmi, 1.17 * (Math.sqrt(6) + 10), 1e-9, "range");
  assert.equal(compute({ eye_height_ft: 6 }).range_nmi, compute({ eye_height_ft: 6 }).horizon_nmi);
});

test("guards", () => {
  for (const bad of [{ eye_height_ft: 0 }, { eye_height_ft: -5 }, { target_height_ft: -1 }, { eye_height_ft: 70000 }]) {
    assert.ok("error" in compute(bad), JSON.stringify(bad));
  }
});
