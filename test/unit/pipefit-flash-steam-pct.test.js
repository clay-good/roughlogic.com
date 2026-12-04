// Flash steam fraction: value-pin (calc-pipefit.js).
//
// computeFlashSteamPct: flash fraction = (hf_high - hf_low) / hfg_low -- the sensible-heat surplus a
//   condensate carries across a pressure drop re-boils to steam. Only the generic sweeps drove it. Values
//   authored from the steam-thermodynamics relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFlashSteamPct as compute } from "../../calc-pipefit.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("hf 309 high, 180 low, hfg 970 -> 13.3% flash", () => {
  const r = compute({ hf_high: 309, hf_low: 180, hfg_low: 970 });
  assert.ok(near(r.flash_fraction, (309 - 180) / 970), "(hf_high - hf_low)/hfg");
  assert.ok(near(r.flash_pct, (309 - 180) / 970 * 100), "13.299%");
});

test("Guards: hfg non-positive, high not above low", () => {
  assert.ok(compute({ hf_high: 309, hf_low: 180, hfg_low: 0 }).error, "zero hfg");
  assert.ok(compute({ hf_high: 180, hf_low: 309, hfg_low: 970 }).error, "no flash when low >= high");
});
