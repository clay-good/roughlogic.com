// spec-v2047 tiedown-wll reference: values read from the 49 CFR 393.108
// tables on eCFR (2026-12-08), and the 393.106(d) half-weight count.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTiedownWLL } from "../../calc-truckingfield.js";

test("tiedown-wll: 393.108 Table 1 chain rows by grade", () => {
  assert.equal(computeTiedownWLL({ material: "chain_g30", size: "1/4" }).wll_lb, 1300);
  assert.equal(computeTiedownWLL({ material: "chain_g43", size: "1/2" }).wll_lb, 9200);
  assert.equal(computeTiedownWLL({ material: "chain_g70", size: "3/8" }).wll_lb, 6600);
  assert.equal(computeTiedownWLL({ material: "chain_g80", size: "5/16" }).wll_lb, 4500);
  assert.equal(computeTiedownWLL({ material: "chain_g100", size: "5/8" }).wll_lb, 22600);
});

test("tiedown-wll: webbing, wire rope and cordage rows", () => {
  assert.equal(computeTiedownWLL({ material: "webbing", size: "1-3/4" }).wll_lb, 1750);
  assert.equal(computeTiedownWLL({ material: "webbing", size: "4" }).wll_lb, 4000);
  assert.equal(computeTiedownWLL({ material: "wire_rope", size: "1" }).wll_lb, 20900);
  assert.equal(computeTiedownWLL({ material: "manila", size: "1/2" }).wll_lb, 315);
  assert.equal(computeTiedownWLL({ material: "polypropylene", size: "3/4" }).wll_lb, 1275);
  assert.equal(computeTiedownWLL({ material: "polyester", size: "1" }).wll_lb, 3300);
  assert.equal(computeTiedownWLL({ material: "nylon", size: "3/8" }).wll_lb, 278);
  assert.equal(computeTiedownWLL({ material: "nylon_double_braid", size: "5/8" }).wll_lb, 1130);
});

test("tiedown-wll: count is ceil(weight / 2 / WLL), exact multiples do not round up", () => {
  const r = computeTiedownWLL({ material: "chain_g70", size: "3/8", cargo_weight_lb: 20000 });
  assert.equal(r.required_wll_lb, 10000);
  assert.equal(r.tiedowns_needed, 2);
  assert.equal(computeTiedownWLL({ material: "webbing", size: "2", cargo_weight_lb: 8000 }).tiedowns_needed, 2);
  assert.equal(computeTiedownWLL({ material: "webbing", size: "2", cargo_weight_lb: 8001 }).tiedowns_needed, 3);
});
