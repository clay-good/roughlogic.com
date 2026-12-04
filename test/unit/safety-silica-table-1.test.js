// OSHA silica Table 1 respirator lookup: value-pin (calc-safety.js).
//
// computeSilicaTable1: 29 CFR 1926.1153 Table 1. With the listed controls fully implemented, each task/location/
//   duration cell gives a minimum respirator APF; the >4 h column is a cliff, not a ramp. Tuckpointing grinders
//   (xi) need APF 10 at <=4 h and APF 25 over 4 h. Controls not fully implemented, or an outdoor-only row run
//   indoors, drops the job to 1926.1153(d) exposure assessment. Expected values authored from the published
//   table, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSilicaTable1 as compute } from "../../calc-safety.js";

test("tuckpointing grinder (xi) outdoors, 3 h: APF 10 with controls in place", () => {
  const r = compute({ task: "xi", location: "outdoors", hours_per_shift: 3, controls_fully_implemented: "yes", apf_provided: 10 });
  assert.equal(r.in_table_1, true);
  assert.equal(r.over_four, false);
  assert.equal(r.required_apf, 10, "<=4 h outdoor column");
  assert.equal(r.has_cliff, true, "25 > 10 across the duration columns");
  assert.equal(r.hours_to_upgrade, 1, "4 - 3 h of headroom");
  assert.equal(r.passes, true, "APF 10 provided meets APF 10 required");
});

test("the duration column is a cliff: over 4 h steps to APF 25", () => {
  const r = compute({ task: "xi", location: "outdoors", hours_per_shift: 5, controls_fully_implemented: "yes", apf_provided: 10 });
  assert.equal(r.over_four, true);
  assert.equal(r.required_apf, 25, ">4 h takes a PAPR / full facepiece");
  assert.equal(r.apf_ok, false, "APF 10 is short");
  assert.equal(r.apf_shortfall, 15);
});

test("a stationary masonry saw (i) needs no respirator with controls", () => {
  const r = compute({ task: "i", location: "outdoors", hours_per_shift: 8, controls_fully_implemented: "yes", apf_provided: 0 });
  assert.equal(r.required_apf, 0);
  assert.equal(r.respirator_required, false);
  assert.equal(r.passes, true);
});

test("controls not fully implemented drops out of Table 1 entirely", () => {
  const r = compute({ task: "xi", location: "outdoors", hours_per_shift: 3, controls_fully_implemented: "no", apf_provided: 25 });
  assert.equal(r.in_table_1, false);
  assert.equal(r.required_apf, null, "falls to 1926.1153(d) exposure assessment");
  assert.equal(r.passes, false);
});

test("an outdoor-only row run indoors leaves Table 1", () => {
  const r = compute({ task: "iii", location: "indoors", hours_per_shift: 2, controls_fully_implemented: "yes", apf_provided: 10 });
  assert.equal(r.indoor_permitted, false, "fiber-cement handheld saw has no indoor entry");
  assert.equal(r.in_table_1, false);
});
