// Population equivalent: value-pin (calc-water.js).
//
// computePopulationEquivalent: PE from BOD = (MGD x BOD x 8.34) / 0.17 lb/capita; PE from flow =
//   gpd / 100; PE from SS = (MGD x SS x 8.34) / 0.20 lb/capita; the governing PE is the largest. Only
//   the generic sweeps drove it. The three per-capita bases and the max are authored here, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePopulationEquivalent } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.5 MGD, 600 BOD, 400 SS: BOD governs at ~14,718 PE", () => {
  const r = computePopulationEquivalent({ flow_mgd: 0.5, bod_mg_l: 600, ss_mg_l: 400 });
  assert.ok(near(r.bod_load_lb, 0.5 * 600 * 8.34), "2,502 lb/day");
  assert.ok(near(r.pe_bod, (0.5 * 600 * 8.34) / 0.17), "BOD load / 0.17");
  assert.ok(near(r.pe_flow, 0.5e6 / 100), "5,000 from flow");
  assert.ok(near(r.pe_ss, (0.5 * 400 * 8.34) / 0.20), "SS load / 0.20");
  assert.ok(near(r.pe_governing, r.pe_bod) && r.governed_by === "BOD", "the largest of the three governs");
});

test("Flow can govern a dilute high-volume discharge", () => {
  const r = computePopulationEquivalent({ flow_mgd: 2, bod_mg_l: 50, ss_mg_l: 0 });
  assert.ok(near(r.pe_flow, 2e6 / 100), "20,000 from flow");
  assert.ok(r.governed_by === "flow" && near(r.pe_governing, r.pe_flow));
  assert.equal(r.pe_ss, null, "SS skipped at 0");
});

test("Guards: non-positive flow or BOD, negative SS", () => {
  assert.ok(computePopulationEquivalent({ flow_mgd: 0, bod_mg_l: 600 }).error, "zero flow refused");
  assert.ok(computePopulationEquivalent({ flow_mgd: 0.5, bod_mg_l: 0 }).error, "zero BOD refused");
  assert.ok(computePopulationEquivalent({ flow_mgd: 0.5, bod_mg_l: 600, ss_mg_l: -1 }).error, "negative SS refused");
});
