// HDS-5 culvert entrance loss coefficients: value hold (calc-drainage.js).
//
// _CULVERT_OUTLET_KE (pipe) and _BOX_OUTLET_KE (box) hold the entrance loss
// coefficient Ke by inlet configuration, used in the outlet-control head-loss
// calculation. The mutation screen (docs/table-mutation-screen.md) found 4 of 7
// (pipe) and 4 of 6 (box) numbers held by no test. A wrong Ke mis-states the
// headwater.
//
// The expected coefficients are authored from the FHWA HDS-5 entrance loss table,
// not copied from the code. Both tables are internal, so each is driven through
// its public compute function (returns ke). The physical range is [0, ~1], the
// well-rounded/groove/beveled entrances are the lowest loss (0.2), and a
// projecting CMP is the highest (0.9).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCulvertOutletControl, computeBoxCulvertOutletControl } from "../../calc-drainage.js";

const PIPE_KE = {
  concrete_groove_projecting: 0.2, concrete_groove_headwall: 0.2,
  concrete_square_headwall: 0.5, beveled_ring: 0.2,
  cmp_headwall: 0.5, cmp_mitered: 0.7, cmp_projecting: 0.9,
};
const BOX_KE = {
  wingwall_30_75: 0.4, wingwall_30_75_r: 0.2, wingwall_90_15: 0.5,
  wingwall_0: 0.7, headwall_square: 0.5, headwall_bevel: 0.2,
};

const pipeKe = (config) =>
  computeCulvertOutletControl({ diameter_in: 24, flow_cfs: 20, length_ft: 50, slope: 0.01, tw_ft: 1, config }).ke;
const boxKe = (config) =>
  computeBoxCulvertOutletControl({ span_in: 36, rise_in: 24, flow_cfs: 30, length_ft: 50, slope: 0.01, tw_ft: 1, config }).ke;

test("HDS-5: pipe culvert entrance loss coefficients match the standard", () => {
  for (const [c, k] of Object.entries(PIPE_KE)) assert.equal(pipeKe(c), k, c);
});

test("HDS-5: box culvert entrance loss coefficients match the standard", () => {
  for (const [c, k] of Object.entries(BOX_KE)) assert.equal(boxKe(c), k, c);
});

test("HDS-5: every Ke is in [0, 1]; a rougher CMP entrance loses more than a smoother one", () => {
  for (const k of [...Object.values(PIPE_KE), ...Object.values(BOX_KE)]) {
    assert.ok(k >= 0 && k <= 1, `Ke ${k} outside [0, 1]`);
  }
  // Within the CMP family the loss grows as the entrance gets cruder.
  assert.ok(pipeKe("cmp_projecting") > pipeKe("cmp_mitered"), "projecting CMP loses more than mitered");
  assert.ok(pipeKe("cmp_mitered") > pipeKe("cmp_headwall"), "mitered CMP loses more than a headwall");
  // A beveled/groove entrance is the lowest-loss end (0.2).
  assert.ok(pipeKe("beveled_ring") <= pipeKe("concrete_square_headwall"), "beveled ring is no worse than a square headwall");
});
