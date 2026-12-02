// Asphalt paver production rate: value-pin (calc-construction.js).
//
// computeAsphaltPavingSpeed is the paving mass balance: lane feet per hour = forward
// speed (ft/min) * working minutes per hour, tons per hour = lane ft/hr * width (ft)
// * depth (in)/12 * density (pcf) / 2000, and the daily figures multiply by hours per
// day. Only the generic bounds sweeps drove it; no test pinned the values. These are
// the volumetric production relations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAsphaltPavingSpeed } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { speed_fpm: 20, width_ft: 12, depth_in: 2, density_pcf: 145, eff_min_per_hr: 50, hours_per_day: 8 };

test("Example: 20 fpm, 12 ft wide, 2 in deep -> 145 tons/hr, 1160 tons/day", () => {
  const r = computeAsphaltPavingSpeed(EX);
  assert.ok(near(r.lane_ft_per_hour, 20 * 50), "lane ft/hr = speed * working minutes = 1000");
  assert.ok(near(r.tons_per_hour, 1000 * 12 * (2 / 12) * 145 / 2000), "tons/hr = lane * width * depth/12 * density / 2000");
  assert.ok(near(r.tons_per_hour, 145), "145 tons/hr");
  assert.ok(near(r.daily_tons, 145 * 8), "daily tons = tons/hr * hours = 1160");
  assert.ok(near(r.daily_lane_ft, 1000 * 8), "daily lane ft = lane ft/hr * hours = 8000");
});

test("Lane feet per hour is forward speed times the working minutes", () => {
  const r = computeAsphaltPavingSpeed({ ...EX, speed_fpm: 30, eff_min_per_hr: 45 });
  assert.ok(near(r.lane_ft_per_hour, 30 * 45), "30 * 45 = 1350 ft/hr");
});

test("Tonnage scales with depth and density but lane feet do not", () => {
  const base = computeAsphaltPavingSpeed(EX);
  const deeper = computeAsphaltPavingSpeed({ ...EX, depth_in: 4 });
  assert.ok(near(deeper.tons_per_hour, 2 * base.tons_per_hour), "double depth -> double tonnage");
  assert.ok(near(deeper.lane_ft_per_hour, base.lane_ft_per_hour), "depth does not change lane feet");
  const denser = computeAsphaltPavingSpeed({ ...EX, density_pcf: 290 });
  assert.ok(near(denser.tons_per_hour, 2 * base.tons_per_hour), "double density -> double tonnage");
});

test("Faster forward speed raises both lane feet and tonnage proportionally", () => {
  const base = computeAsphaltPavingSpeed(EX);
  const fast = computeAsphaltPavingSpeed({ ...EX, speed_fpm: 40 });
  assert.ok(near(fast.lane_ft_per_hour, 2 * base.lane_ft_per_hour), "double speed -> double lane feet");
  assert.ok(near(fast.tons_per_hour, 2 * base.tons_per_hour), "double speed -> double tonnage");
});

test("The daily figures are the hourly rates times hours per day", () => {
  const r = computeAsphaltPavingSpeed({ ...EX, hours_per_day: 10 });
  assert.ok(near(r.daily_tons, r.tons_per_hour * 10), "daily tons = tons/hr * 10");
  assert.ok(near(r.daily_lane_ft, r.lane_ft_per_hour * 10), "daily lane ft = lane ft/hr * 10");
});

test("Over-range time and non-positive inputs are refused", () => {
  assert.ok(computeAsphaltPavingSpeed({ ...EX, eff_min_per_hr: 70 }).error, "working minutes > 60 refused");
  assert.ok(computeAsphaltPavingSpeed({ ...EX, hours_per_day: 25 }).error, "hours > 24 refused");
  assert.ok(computeAsphaltPavingSpeed({ ...EX, speed_fpm: 0 }).error, "zero speed refused");
  assert.ok(computeAsphaltPavingSpeed({ ...EX, width_ft: 0 }).error, "zero width refused");
  assert.ok(computeAsphaltPavingSpeed({ ...EX, depth_in: 0 }).error, "zero depth refused");
});
