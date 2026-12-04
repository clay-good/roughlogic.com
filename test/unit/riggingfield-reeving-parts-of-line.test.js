// Reeving parts of line: value-pin (calc-riggingfield.js).
//
// computeReevingPartsOfLine: a block-and-tackle with N parts divides the load by N in the frictionless ideal,
//   but each sheave loses a factor k, and the loss stacks: hauling-line pull = load x (1 - k) / (1 - k^N), and
//   when the line leaves over one more (lead) sheave, pull = that / k. Reeving efficiency = load / (N x pull).
//   This matches the Crosby "How to Figure Line Parts" ratios. Expected values authored from the published
//   relation, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeReevingPartsOfLine as compute } from "../../calc-riggingfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20,000 lb on 4 parts, k = 0.98, over a lead sheave: ~5,258 lb pull", () => {
  const r = compute({ load_lb: 20000, parts_of_line: 4, sheave_efficiency: 0.98, lead_sheave: 1 });
  const base = 20000 * (1 - 0.98) / (1 - Math.pow(0.98, 4));
  assert.ok(near(r.hauling_line_pull_lb, base / 0.98), "load(1-k)/(1-k^N)/k = 5,257.7 lb");
  assert.ok(near(r.frictionless_pull_lb, 20000 / 4), "frictionless 5,000 lb");
  assert.ok(near(r.reeving_efficiency, 20000 / (4 * (base / 0.98))), "95.1% with the lead sheave");
  assert.ok(r.hauling_line_pull_lb > r.frictionless_pull_lb, "friction raises the pull above the ideal");
});

test("dropping the lead sheave raises the efficiency to 97.0%", () => {
  const r = compute({ load_lb: 20000, parts_of_line: 4, sheave_efficiency: 0.98, lead_sheave: 0 });
  const base = 20000 * (1 - 0.98) / (1 - Math.pow(0.98, 4));
  assert.ok(near(r.hauling_line_pull_lb, base), "no extra lead-sheave factor");
  assert.ok(near(r.reeving_efficiency, 20000 / (4 * base)), "97.0%");
});

test("a frictionless pulley (k = 1) divides the load exactly by N", () => {
  const r = compute({ load_lb: 20000, parts_of_line: 4, sheave_efficiency: 1, lead_sheave: 0 });
  assert.ok(near(r.hauling_line_pull_lb, 5000), "load / N");
  assert.ok(near(r.reeving_efficiency, 1), "100% efficiency");
});
