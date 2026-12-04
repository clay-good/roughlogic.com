// TR-55 composite curve number: value-pin (calc-drainage.js).
//
// computeCompositeCurveNumber: connected CNc = CNp + (Pimp/100)(98 - CNp) [fig 2-3]; unconnected multiplies
//   the impervious lift by (1 - 0.5 R) [fig 2-4]. Only the generic sweeps drove it. Values authored from
//   TR-55 Chapter 2, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCompositeCurveNumber as compute } from "../../calc-drainage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("TR-55 example 2-4: CNp 74, 25% impervious, half unconnected (R 0.5) -> 78.5", () => {
  const r = compute({ pervious_cn: 74, impervious_pct: 25, connection: "unconnected", unconnected_ratio: 0.5 });
  const gap = (98 - 74) * 0.25;
  assert.ok(near(r.composite_cn, 74 + gap * (1 - 0.5 * 0.5)), "CNp + gap(1 - 0.5R) = 78.5");
});

test("All-connected is the full impervious lift (fig 2-3) -> 80.0", () => {
  const r = compute({ pervious_cn: 74, impervious_pct: 25, connection: "connected" });
  assert.ok(near(r.composite_cn, 74 + (98 - 74) * 0.25), "CNp + (Pimp/100)(98 - CNp) = 80");
});

test("Unconnected above 30% impervious is flagged out of range", () => {
  const r = compute({ pervious_cn: 74, impervious_pct: 40, connection: "unconnected", unconnected_ratio: 0.5 });
  assert.equal(r.unconnected_out_of_range, true);
});

test("Guards: pervious CN out of range, bad connection", () => {
  assert.ok(compute({ pervious_cn: 0, impervious_pct: 25 }).error, "CN 0 refused");
  assert.ok(compute({ pervious_cn: 74, impervious_pct: 25, connection: "foo" }).error, "bad connection");
});
