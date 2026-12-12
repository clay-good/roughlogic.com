// Education constants: critical z-values (calc-edu.js).
//
// Z_CRITICAL (two-tailed critical z-values) backs the confidence-interval tool.
// A mutation screen (docs/table-mutation-screen.md) found most of its values
// held by no test. A wrong z skews every confidence interval. (The GPA scale
// pinned here went with gpa-calculator, cut by spec-v2056.)
//
// Values authored here from the standard normal distribution, not copied from
// the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConfidenceInterval } from "../../calc-edu.js";

// Two-tailed critical z-values of the standard normal, by confidence percent.
const Z = { 80: 1.2816, 90: 1.6449, 95: 1.9600, 98: 2.3263, 99: 2.5758 };

test("Standard normal: computeConfidenceInterval pins every critical z", () => {
  for (const [conf, z] of Object.entries(Z)) {
    const r = computeConfidenceInterval({ mode: "proportion", n: 100, proportion: 0.5, confidence_pct: Number(conf) });
    assert.ok(!r.error, `${conf}%: ${r.error || "ok"}`);
    assert.equal(r.z_critical, z, `${conf}% critical z`);
  }
});
