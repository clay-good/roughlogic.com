import test from "node:test";
import assert from "node:assert/strict";
import { computeWeirHeadFromFlow as compute } from "../../calc-openchannel.js";

// Expected values authored from the sharp-crested weir ratings, inverted for head.
// 90-deg V-notch:  Q = C H^2.48  ->  H = (Q/C)^(1/2.48), C = 2.49.
// Suppressed rect: Q = C L H^1.5 ->  H = (Q/(C L))^(2/3), C = 3.33.
// Contracted rect: effective crest L - 0.2 H depends on H, so Q = C (L-0.2H) H^1.5
// is solved iteratively -> a larger head than the suppressed weir for the same flow.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("V-notch 90: head for a 10 cfs target", () => {
  const r = compute({ weir_type: "vnotch90", target_flow_cfs: 10 });
  assert.ok(near(r.head_ft, Math.pow(10 / 2.49, 1 / 2.48))); // ~1.75 ft
  assert.equal(r.low_accuracy, false);
});

test("V-notch 90: Q = C gives exactly 1 ft of head (the C*H^2.48 round-trip)", () => {
  const r = compute({ weir_type: "vnotch90", target_flow_cfs: 2.49 });
  assert.equal(r.head_ft, 1);
});

test("suppressed rectangular: 13.32 cfs on a 4 ft crest is 1 ft of head", () => {
  const r = compute({ weir_type: "rect_suppressed", target_flow_cfs: 13.32, crest_length_ft: 4 });
  assert.ok(near(r.head_ft, Math.pow(13.32 / (3.33 * 4), 2 / 3))); // 1.0 ft
  assert.ok(Math.abs(r.head_ft - 1) < 1e-9);
});

test("contracted rectangular needs more head than suppressed, satisfying its fixed point", () => {
  const Q = 13.32, L = 4, C = 3.33;
  const r = compute({ weir_type: "rect_contracted", target_flow_cfs: 13.32, crest_length_ft: 4 });
  const sup = compute({ weir_type: "rect_suppressed", target_flow_cfs: 13.32, crest_length_ft: 4 });
  assert.ok(r.head_ft > sup.head_ft); // end contractions shrink the crest -> higher head
  // At convergence Q = C (L - 0.2 H) H^1.5.
  const H = r.head_ft;
  assert.ok(near(Q, C * (L - 0.2 * H) * Math.pow(H, 1.5), 1e-6));
});
