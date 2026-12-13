import { test } from "node:test";
import assert from "node:assert/strict";
import { computeDeckBeamPost } from "../../calc-construction.js";

// spec-v2064: blank post spacing lists the largest spacing each beam carries.
test("spec-v2064: a blank post spacing lists each beam's largest spacing", () => {
  const r = computeDeckBeamPost({ joist_span_ft: 12, beam_span_ft: null, species_grade: "SYP_No2" });
  const by = Object.fromEntries(r.post_spacing_options.map((o) => [o.beam_label, o.max_post_spacing_ft]));
  assert.equal(r.post_spacing_options.length, 6);
  assert.ok(Math.abs(by["(2) 2x8 SYP No2"] - 7.35) < 0.01);
  assert.ok(Math.abs(by["(2) 2x12 SYP No2"] - 10.27) < 0.01);
  assert.ok(Math.abs(by["(3) 2x12 SYP No2"] - 12.58) < 0.01);
  // Each is the sizing path's own allowable span for that beam.
  const sized = computeDeckBeamPost({ joist_span_ft: 12, beam_span_ft: 8, species_grade: "SYP_No2" });
  assert.equal(sized.beam_label, "(2) 2x10 SYP No2");
  assert.equal(by["(2) 2x10 SYP No2"], sized.beam_allowable_span_ft);
  // Spacing at a listed maximum still picks that beam; just past it does not.
  assert.equal(computeDeckBeamPost({ joist_span_ft: 12, beam_span_ft: by["(2) 2x8 SYP No2"] }).beam_label, "(2) 2x8 SYP No2");
  assert.equal(computeDeckBeamPost({ joist_span_ft: 12, beam_span_ft: by["(2) 2x8 SYP No2"] + 0.01 }).beam_label, "(2) 2x10 SYP No2");
  // A deeper deck shortens every spacing.
  const deep = computeDeckBeamPost({ joist_span_ft: 16, beam_span_ft: null });
  assert.ok(deep.post_spacing_options.every((o, i) => o.max_post_spacing_ft < r.post_spacing_options[i].max_post_spacing_ft));
  // A typed 0 is still refused.
  assert.match(computeDeckBeamPost({ joist_span_ft: 12, beam_span_ft: 0 }).error, /must be positive/);
});
