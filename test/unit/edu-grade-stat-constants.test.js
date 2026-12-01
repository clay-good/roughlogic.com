// Education constants: GPA scale and critical z-values (calc-edu.js).
//
// GPA_LETTER_POINTS (standard US 4.0 unweighted scale) and Z_CRITICAL
// (two-tailed critical z-values) back the GPA and confidence-interval tools. A
// mutation screen (docs/table-mutation-screen.md) found most of their values
// held by no test. A wrong grade point skews a GPA; a wrong z skews every
// confidence interval.
//
// Values authored here from the standard US GPA scale and the standard normal
// distribution, not copied from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGPA, computeConfidenceInterval } from "../../calc-edu.js";

// Standard US unweighted 4.0 grade-point scale.
const GPA = {
  "A+": 4.0, "A": 4.0, "A-": 3.7,
  "B+": 3.3, "B": 3.0, "B-": 2.7,
  "C+": 2.3, "C": 2.0, "C-": 1.7,
  "D+": 1.3, "D": 1.0, "D-": 0.7,
  "F": 0.0,
};

test("US 4.0 scale: computeGPA pins every letter's grade points", () => {
  for (const [letter, points] of Object.entries(GPA)) {
    // One 1-credit regular course -> unweighted GPA == that letter's points.
    const r = computeGPA({ courses: [{ letter, credits: 1, track: "regular" }] });
    assert.ok(!r.error, `${letter}: ${r.error || "ok"}`);
    assert.equal(r.unweighted_gpa, points, `${letter} grade points`);
  }
});

// Two-tailed critical z-values of the standard normal, by confidence percent.
const Z = { 80: 1.2816, 90: 1.6449, 95: 1.9600, 98: 2.3263, 99: 2.5758 };

test("Standard normal: computeConfidenceInterval pins every critical z", () => {
  for (const [conf, z] of Object.entries(Z)) {
    const r = computeConfidenceInterval({ mode: "proportion", n: 100, proportion: 0.5, confidence_pct: Number(conf) });
    assert.ok(!r.error, `${conf}%: ${r.error || "ok"}`);
    assert.equal(r.z_critical, z, `${conf}% critical z`);
  }
});
