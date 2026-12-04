// Air-compressor CFM and duty sizing: value-pin (calc-millwright.js).
//
// computeAirCompressorCfmSizing: connected = sum(qty*cfm), average = sum(qty*cfm*duty), with-leaks =
//   average*(1+leak), design = with-leaks*(1+growth), motor hp = design / cfm-per-hp. Only the generic
//   sweeps drove it. Values authored from the duty-weighted demand build-up, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAirCompressorCfmSizing as compute } from "../../calc-millwright.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2 impacts @5/50%, 1 sander @12/70%, 1 blow gun @3/10%; 15% leak, 20% growth, 4 cfm/hp", () => {
  const r = compute({ tool1_qty: 2, tool1_cfm: 5, tool1_duty: 0.5, tool2_qty: 1, tool2_cfm: 12, tool2_duty: 0.7, tool3_qty: 1, tool3_cfm: 3, tool3_duty: 0.1, leak_allowance_pct: 15, growth_allowance_pct: 20, cfm_per_hp: 4 });
  assert.ok(near(r.connected_cfm, 2 * 5 + 12 + 3), "connected 25 cfm");
  const avg = 2 * 5 * 0.5 + 12 * 0.7 + 3 * 0.1;
  assert.ok(near(r.average_cfm, avg), "duty-weighted 13.7 cfm");
  assert.ok(near(r.with_leaks_cfm, avg * 1.15), "with 15% leaks");
  assert.ok(near(r.design_cfm, avg * 1.15 * 1.20), "design after 20% growth");
  assert.ok(near(r.motor_hp, avg * 1.15 * 1.20 / 4), "4.73 hp at 4 cfm/hp");
});

test("Connected load is the trigger-down sum, well above the duty-weighted demand", () => {
  const r = compute({ tool1_qty: 2, tool1_cfm: 5, tool1_duty: 0.5, tool2_qty: 1, tool2_cfm: 12, tool2_duty: 0.7, tool3_qty: 1, tool3_cfm: 3, tool3_duty: 0.1 });
  assert.ok(r.connected_cfm > r.average_cfm);
  assert.ok(near(r.connected_hp, 25 / 4), "sizing on connected buys 6.25 hp");
});

test("Guards: a tool with cfm but no duty, no active tool", () => {
  assert.ok(compute({ tool1_qty: 2, tool1_cfm: 5, tool1_duty: 0 }).error, "missing duty");
  assert.ok(compute({ tool1_qty: 0, tool1_cfm: 0 }).error, "no tool entered");
});
