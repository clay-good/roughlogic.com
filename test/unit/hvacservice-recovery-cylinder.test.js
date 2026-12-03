// Recovery-cylinder 80% fill limit: value-pin (calc-hvacservice.js).
//
// computeRecoveryCylinder: specific gravity = refrigerant density / 8.34 lb/gal; the max net charge =
//   fill fraction (<=0.8, the EPA 608 safe-fill rule) x water capacity x specific gravity; remaining =
//   max(0, max - current); pct full = current / max x 100. Only the generic sweeps drove it. The
//   80% rule and the WC x SG capacity are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRecoveryCylinder } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("47 lb WC, 11.76 lb/gal refrigerant, empty -> max = 0.8 x 47 x (11.76/8.34)", () => {
  const r = computeRecoveryCylinder({ water_capacity_lb: 47, refrig_density_lb_gal: 11.76, current_net_lb: 0, fill_fraction: 0.8 });
  assert.ok(near(r.specific_gravity, 11.76 / 8.34), "SG = density / 8.34");
  assert.ok(near(r.max_net_lb, 0.8 * 47 * (11.76 / 8.34)), "max = fill x WC x SG");
  assert.ok(near(r.remaining_lb, r.max_net_lb), "empty -> all of it remains");
  assert.equal(r.pct_full, 0);
  assert.equal(r.action, "ok to fill");
});

test("At a density of 8.34 lb/gal (SG 1), a 50 lb WC cylinder tops at 40 lb net", () => {
  const r = computeRecoveryCylinder({ water_capacity_lb: 50, refrig_density_lb_gal: 8.34, current_net_lb: 40, fill_fraction: 0.8 });
  assert.ok(near(r.specific_gravity, 1));
  assert.equal(r.max_net_lb, 40, "0.8 x 50 x 1");
  assert.equal(r.remaining_lb, 0, "already at the 80% max");
  assert.equal(r.pct_full, 100);
  assert.equal(r.action, "do not fill");
});

test("Max charge is linear in water capacity and in fill fraction", () => {
  const base = computeRecoveryCylinder({ water_capacity_lb: 50, refrig_density_lb_gal: 10, fill_fraction: 0.8 });
  const bigger = computeRecoveryCylinder({ water_capacity_lb: 100, refrig_density_lb_gal: 10, fill_fraction: 0.8 });
  const lessFill = computeRecoveryCylinder({ water_capacity_lb: 50, refrig_density_lb_gal: 10, fill_fraction: 0.4 });
  assert.ok(near(bigger.max_net_lb, base.max_net_lb * 2), "twice the WC, twice the max");
  assert.ok(near(lessFill.max_net_lb, base.max_net_lb / 2), "half the fill, half the max");
});

test("Guards: non-positive WC or density, fill fraction over 0.8 or non-positive, negative current", () => {
  assert.ok(computeRecoveryCylinder({ water_capacity_lb: 0, refrig_density_lb_gal: 10 }).error, "zero WC refused");
  assert.ok(computeRecoveryCylinder({ water_capacity_lb: 47, refrig_density_lb_gal: 0 }).error, "zero density refused");
  assert.ok(computeRecoveryCylinder({ water_capacity_lb: 47, refrig_density_lb_gal: 10, fill_fraction: 0.9 }).error, "fill over 0.8 refused");
  assert.ok(computeRecoveryCylinder({ water_capacity_lb: 47, refrig_density_lb_gal: 10, current_net_lb: -1 }).error, "negative current refused");
});
