import test from "node:test";
import assert from "node:assert/strict";
import { computeGeneratorDroopLoadShare as compute } from "../../calc-reliefpower.js";

// Expected values authored from the published droop load-sharing model
// (Woodward Application Note 01302): with every governor in droop, the paralleled
// units settle at one bus frequency and each delivers the load its straight droop
// line gives at that frequency. For a unit rated P kW at D% droop on a rated
// frequency f0, the droop line runs from the no-load setpoint fnl down to
// (fnl - P/k) at full load, where the stiffness k = P / ((D/100) * f0) kW/Hz.
// Solving the straight-line system for the common bus frequency:
//   bus = ( Sum(k_i * fnl_i) - load ) / Sum(k_i),   share_i = k_i * (fnl_i - bus).
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("two matched 100 kW / 5% units share a 100 kW load equally", () => {
  const f0 = 60, load = 100;
  // k = 100 / (0.05 * 60) = 33.333... kW/Hz for each unit.
  const k = 100 / (0.05 * f0);
  const sumK = k + k;
  const bus = (k * 62 + k * 62 - load) / sumK; // both no-load setpoints 62 Hz
  const share = k * (62 - bus);
  // Published check: 5% droop means full load (100 kW) at 59 Hz, no load at 62 Hz.
  assert.ok(near(62 - 100 / k, 59));

  const r = compute({
    unit1_kw: 100, unit1_droop_pct: 5, unit1_no_load_hz: 62,
    unit2_kw: 100, unit2_droop_pct: 5, unit2_no_load_hz: 62,
    rated_hz: 60, load_kw: 100,
  });
  assert.equal(r.unit_count, 2);
  assert.equal(r.total_rating_kw, 200);
  assert.ok(near(r.unit1_kw_per_hz, k)); // 33.333... kW/Hz
  assert.ok(near(r.bus_hz, bus)); // 60.5 Hz
  assert.ok(near(r.bus_hz, 60.5));
  assert.ok(near(r.unit1_load_kw, share)); // 50 kW
  assert.ok(near(r.unit2_load_kw, 50));
  assert.ok(near(r.unit1_load_pct, 50));
  assert.equal(r.any_overloaded, false);
  assert.equal(r.any_motoring, false);
  assert.equal(r.verdict, "every unit within its rating");
});

test("matched units reach rating together at the full-load frequency", () => {
  const r = compute({
    unit1_kw: 100, unit1_droop_pct: 5, unit1_no_load_hz: 62,
    unit2_kw: 100, unit2_droop_pct: 5, unit2_no_load_hz: 62,
    rated_hz: 60, load_kw: 100,
  });
  // Both droop lines hit full load at 59 Hz, carrying the combined 200 kW there.
  assert.equal(r.first_full_unit, "all units together");
  assert.ok(near(r.first_full_bus_hz, 59));
  assert.ok(near(r.first_full_load_kw, 200));
  // Matched comparison: mean droop 5%, no-load setpoint giving rated f at full load.
  assert.ok(near(r.matched_droop_pct, 5));
  assert.ok(near(r.matched_load_pct, 50));
  assert.ok(near(r.matched_bus_hz, 61.5)); // 60*1.05 - 0.05*60*0.5
});

test("a stiffer unit carries more and reaches its rating first", () => {
  // Unit 1: 200 kW at 3% droop -> k1 = 200/(0.03*60) = 111.11 kW/Hz.
  // Unit 2: 100 kW at 5% droop -> k2 = 100/(0.05*60) = 33.333 kW/Hz.
  const k1 = 200 / (0.03 * 60), k2 = 100 / (0.05 * 60);
  const bus = (k1 * 61.8 + k2 * 62 - 150) / (k1 + k2);
  const p1 = k1 * (61.8 - bus), p2 = k2 * (62 - bus);
  const r = compute({
    unit1_kw: 200, unit1_droop_pct: 3, unit1_no_load_hz: 61.8,
    unit2_kw: 100, unit2_droop_pct: 5, unit2_no_load_hz: 62,
    rated_hz: 60, load_kw: 150,
  });
  assert.equal(r.total_rating_kw, 300);
  assert.ok(near(r.unit1_kw_per_hz, k1));
  assert.ok(near(r.bus_hz, bus));
  assert.ok(near(r.unit1_load_kw, p1)); // ~110.26 kW, more than half the load
  assert.ok(near(r.unit2_load_kw, p2)); // ~39.74 kW
  assert.ok(r.unit1_load_kw > r.unit2_load_kw);
  // Unit 1 has the higher full-load frequency, so it reaches rating first.
  assert.equal(r.first_full_unit, "unit 1");
  assert.ok(near(r.first_full_bus_hz, 60));
});
