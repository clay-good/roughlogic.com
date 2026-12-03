// Chimney height for a target net draft (inverse of the stack effect): value-pin (calc-hvacservice.js).
//
// computeChimneyHeightForDraft: inverting D_net = net_factor x 0.52 x B x H x (1/T_o - 1/T_m) for H,
//   H = D_net / (net_factor x 0.52 x B x (1/T_o - 1/T_m)), temperatures absolute (F + 460). Only the
//   generic sweeps drove it. The inverse is authored here, not read from the code, and it round-trips
//   against the forward chimney-draft tile.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeChimneyHeightForDraft } from "../../calc-hvacservice.js";
import { computeChimneyDraft } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("The height for a target net draft matches the inverse formula", () => {
  const To = 60 + 460, Tm = 350 + 460;
  const target = 0.09;
  const r = computeChimneyHeightForDraft({ target_draft_net_inwc: target, ambient_temp_f: 60, mean_flue_temp_f: 350, baro_psia: 14.7, net_factor: 0.6 });
  const expected = target / (0.6 * 0.52 * 14.7 * (1 / To - 1 / Tm));
  assert.ok(near(r.required_height_ft, expected), "H = D_net / (factor 0.52 B (1/To - 1/Tm))");
});

test("Round-trips through the forward chimney-draft tile", () => {
  const fwd = computeChimneyDraft({ stack_height_ft: 30, ambient_temp_f: 60, mean_flue_temp_f: 350, baro_psia: 14.7, net_factor: 0.6 });
  const back = computeChimneyHeightForDraft({ target_draft_net_inwc: fwd.draft_net_inwc, ambient_temp_f: 60, mean_flue_temp_f: 350, baro_psia: 14.7, net_factor: 0.6 });
  assert.ok(near(back.required_height_ft, 30), "the net draft of a 30 ft stack needs a 30 ft stack");
});

test("A larger target draft needs a taller stack", () => {
  const small = computeChimneyHeightForDraft({ target_draft_net_inwc: 0.05, ambient_temp_f: 60, mean_flue_temp_f: 350 });
  const big = computeChimneyHeightForDraft({ target_draft_net_inwc: 0.10, ambient_temp_f: 60, mean_flue_temp_f: 350 });
  assert.ok(near(big.required_height_ft, small.required_height_ft * 2), "double the draft, double the height");
});

test("Guards: missing temps, flue not above ambient, factor over 1, non-positive target", () => {
  assert.ok(computeChimneyHeightForDraft({ target_draft_net_inwc: 0.09, ambient_temp_f: null, mean_flue_temp_f: 350 }).error, "missing ambient refused");
  assert.ok(computeChimneyHeightForDraft({ target_draft_net_inwc: 0.09, ambient_temp_f: 350, mean_flue_temp_f: 60 }).error, "flue not above ambient refused");
  assert.ok(computeChimneyHeightForDraft({ target_draft_net_inwc: 0.09, ambient_temp_f: 60, mean_flue_temp_f: 350, net_factor: 1.2 }).error, "factor over 1 refused");
  assert.ok(computeChimneyHeightForDraft({ target_draft_net_inwc: 0, ambient_temp_f: 60, mean_flue_temp_f: 350 }).error, "zero target refused");
});
