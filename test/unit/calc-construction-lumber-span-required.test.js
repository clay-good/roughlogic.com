import { test } from "node:test";
import assert from "node:assert/strict";
import { computeLumberSpan } from "../../calc-construction.js";

const base = { species_grade: "DF-L_No2", total_load_psf: 50, live_load_psf: 40 };

// spec-v2062: the smallest size is the first whose own allowable span reaches the need.
test("spec-v2062: a required span finds the smallest nominal size", () => {
  const span = (z) => computeLumberSpan({ ...base, nominal_size: z }).allowable_span_ft;
  for (const [need, want] of [[10, "2x8"], [14, "2x10"], [17, "2x12"]]) {
    const r = computeLumberSpan({ ...base, required_span_ft: need });
    assert.equal(r.smallest_size, want, String(need));
    assert.equal(r.allowable_span_ft, span(want));
    assert.equal(r.required_span_ft, need);
  }
  // The size before it falls short; exactly at a size's span still picks it.
  assert.ok(span("2x8") < 14 && span("2x10") >= 14);
  assert.equal(computeLumberSpan({ ...base, required_span_ft: span("2x10") }).smallest_size, "2x10");
  assert.match(computeLumberSpan({ ...base, required_span_ft: 22 }).error, /No size up to 2x12 spans 22 ft/);
  assert.match(computeLumberSpan({ ...base, required_span_ft: -1 }).error, /greater than 0/);
  // Blank: unchanged.
  assert.equal(computeLumberSpan({ ...base, nominal_size: "2x10" }).smallest_size, undefined);
});
