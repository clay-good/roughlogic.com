// Air admittance valve install screen (IPC 918): value-pin (calc-plumbingcode.js).
//
// computeAavInstallCheck: IPC 918.7 requires at least one vent to the outdoors regardless; 918.4 sets
//   the valve >= 4 in above the branch/fixture drain and >= 6 in above insulation; it must be in a
//   ventilated, accessible space; capacity needs the valve DFU rating >= DFU served. Thresholds
//   authored from IPC 918, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAavInstallCheck as compute } from "../../calc-plumbingcode.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("compliant AAV passes every gate", () => {
  const r = compute({ height_above_drain_in: 6, height_above_insulation_in: 8, has_outdoor_vent: "yes", ventilated_space: "yes", accessible: "yes", dfu_served: 8, valve_dfu_rating: 20 });
  assert.equal(r.drain_ok, true, "6 >= 4 in above drain");
  assert.equal(r.insulation_ok, true, "8 >= 6 in above insulation");
  assert.equal(r.outdoor_vent_ok, true);
  assert.equal(r.ventilated_ok, true);
  assert.equal(r.accessible_ok, true);
  assert.equal(r.dfu_ok, true, "20 >= 8 DFU");
  assert.ok(near(r.dfu_margin, 12), "20 - 8");
  assert.equal(r.passes, true);
});

test("918.4 drain height: 3 in is short of the 4 in minimum", () => {
  const r = compute({ height_above_drain_in: 3, height_above_insulation_in: 8, dfu_served: 4, valve_dfu_rating: 10 });
  assert.equal(r.drain_ok, false, "3 < 4");
  assert.ok(near(r.drain_deficit_in, 1), "4 - 3");
  assert.equal(r.passes, false);
});

test("918.4 insulation height: 5 in is short of the 6 in minimum", () => {
  const r = compute({ height_above_drain_in: 6, height_above_insulation_in: 5, dfu_served: 4, valve_dfu_rating: 10 });
  assert.equal(r.has_insulation, true);
  assert.equal(r.insulation_ok, false, "5 < 6");
  assert.ok(near(r.insulation_deficit_in, 1), "6 - 5");
  assert.equal(r.passes, false);
});

test("918.7: no vent to the outdoors voids the rest even when placement is fine", () => {
  const r = compute({ height_above_drain_in: 6, height_above_insulation_in: 8, has_outdoor_vent: "no", dfu_served: 4, valve_dfu_rating: 10 });
  assert.equal(r.outdoor_vent_ok, false);
  assert.equal(r.drain_ok, true);
  assert.equal(r.passes, false, "one outdoor vent is mandatory");
});

test("sealed or inaccessible space fails placement", () => {
  const sealed = compute({ height_above_drain_in: 6, height_above_insulation_in: 8, ventilated_space: "no" });
  assert.equal(sealed.ventilated_ok, false);
  assert.equal(sealed.passes, false);
  const buried = compute({ height_above_drain_in: 6, height_above_insulation_in: 8, accessible: "no" });
  assert.equal(buried.accessible_ok, false);
  assert.equal(buried.passes, false);
});

test("capacity: a 10 DFU valve under 14 DFU served fails", () => {
  const r = compute({ height_above_drain_in: 6, height_above_insulation_in: 8, dfu_served: 14, valve_dfu_rating: 10 });
  assert.equal(r.rated, true);
  assert.equal(r.dfu_ok, false, "10 < 14");
  assert.ok(near(r.dfu_margin, -4), "10 - 14");
  assert.equal(r.passes, false);
});

test("no insulation height entered leaves that gate null (not a failure)", () => {
  const r = compute({ height_above_drain_in: 6, height_above_insulation_in: 0, dfu_served: 4, valve_dfu_rating: 10 });
  assert.equal(r.has_insulation, false);
  assert.equal(r.insulation_ok, null);
  assert.equal(r.passes, true, "drain + service gates all pass");
});
