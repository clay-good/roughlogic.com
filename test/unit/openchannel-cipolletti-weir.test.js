import test from "node:test";
import assert from "node:assert/strict";
import { computeCipollettiWeir as compute } from "../../calc-openchannel.js";

// Expected values authored from the USBR Cipolletti (trapezoidal 4:1) weir
// rating: Q = 3.367 * L * H^(3/2) in cfs, with crest length L and head H in feet.
// The 4:1 side batter compensates for end contraction, so the full crest length
// is used with no deduction. Unit conversions: gpm = cfs * (60*1728/231),
// MGD = gpm * 1440 / 1e6. A head below ~0.2 ft or above the crest length is flagged.
const GPM_PER_CFS = 60 * 1728 / 231;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a 3 ft crest at 0.5 ft of head passes 3.57 cfs", () => {
  const L = 3, H = 0.5;
  const r = compute({ crest_length_ft: 3, head_ft: 0.5 });
  assert.ok(near(r.flow_cfs, 3.367 * L * Math.pow(H, 1.5))); // 3.571 cfs
  assert.ok(Math.abs(r.flow_cfs - 3.57) < 0.01);
  assert.ok(near(r.flow_gpm, r.flow_cfs * GPM_PER_CFS)); // ~1,603 gpm
  assert.ok(near(r.flow_mgd, r.flow_gpm * 1440 / 1e6)); // ~2.31 MGD
  assert.equal(r.low_accuracy, false); // 0.2 <= H <= L
});

test("a head below 0.2 ft is flagged low-accuracy", () => {
  const r = compute({ crest_length_ft: 1, head_ft: 0.1 });
  assert.ok(near(r.flow_cfs, 3.367 * 1 * Math.pow(0.1, 1.5)));
  assert.equal(r.low_accuracy, true);
});
