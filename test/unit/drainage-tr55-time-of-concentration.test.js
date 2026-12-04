// TR-55 velocity-method time of concentration: value-pin (calc-drainage.js).
//
// computeTr55TimeOfConcentration: sheet Tt = 0.007 (n L)^0.8 / (P2^0.5 s^0.4); shallow V = 16.1345 sqrt(s)
//   unpaved / 20.3282 paved, Tt = L/(3600 V); channel Manning V = (1.49/n) R^(2/3) sqrt(s); Tc = sum. Only
//   the generic sweeps drove it. Values authored from TR-55 Chapter 3, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTr55TimeOfConcentration as compute } from "../../calc-drainage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("All three segments sum to Tc (TR-55 Chapter 3 example inputs)", () => {
  const r = compute({ sheet_n: 0.24, sheet_length_ft: 100, p2_in: 3.6, sheet_slope: 0.01, shallow_surface: "unpaved", shallow_length_ft: 1400, shallow_slope: 0.01, channel_n: 0.05, channel_hyd_radius_ft: 0.75, channel_length_ft: 3000, channel_slope: 0.005 });
  const sheet = 0.007 * Math.pow(0.24 * 100, 0.8) / (Math.sqrt(3.6) * Math.pow(0.01, 0.4));
  const vsh = 16.1345 * Math.sqrt(0.01), ttsh = 1400 / (3600 * vsh);
  const vch = (1.49 / 0.05) * Math.pow(0.75, 2 / 3) * Math.sqrt(0.005), ttch = 3000 / (3600 * vch);
  assert.ok(near(r.tt_sheet_min, sheet * 60), "sheet-flow Eq 3-3");
  assert.ok(near(r.v_shallow_fps, vsh), "shallow unpaved V = 16.1345 sqrt(s)");
  assert.ok(near(r.v_channel_fps, vch), "channel Manning V = (1.49/n) R^(2/3) sqrt(s)");
  assert.ok(near(r.tc_hr, sheet + ttsh + ttch), "Tc = sum of the three travel times");
});

test("Paved shallow flow is faster than unpaved for the same slope", () => {
  const unpaved = compute({ shallow_surface: "unpaved", shallow_length_ft: 500, shallow_slope: 0.02 });
  const paved = compute({ shallow_surface: "paved", shallow_length_ft: 500, shallow_slope: 0.02 });
  assert.ok(near(paved.v_shallow_fps, 20.3282 * Math.sqrt(0.02)), "paved k = 20.3282");
  assert.ok(paved.v_shallow_fps > unpaved.v_shallow_fps, "paved is faster");
});

test("Sheet flow over 100 ft is flagged", () => {
  const r = compute({ sheet_n: 0.24, sheet_length_ft: 150, p2_in: 3.6, sheet_slope: 0.01 });
  assert.equal(r.sheet_over_100, true);
});

test("Guards: no segment length, negative length", () => {
  assert.ok(compute({}).error, "no segment refused");
  assert.ok(compute({ sheet_length_ft: -10 }).error, "negative length refused");
});
