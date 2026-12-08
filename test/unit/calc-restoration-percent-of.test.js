// spec-v2050 percent-of: reference suite. Values worked by hand from the
// definition of the percent as 0.01 (NIST SP 811 7.10.2), not from the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computePercentOf } from "../../calc-restoration.js";

const near = (a, b) => assert.ok(Math.abs(a - b) <= 1e-9, `${a} vs ${b}`);

test("percent-of: 15% of 240", () => {
  const r = computePercentOf({ percent: 15, number: 240 });
  near(r.part, 36); near(r.increased, 276); near(r.decreased, 204);
});

test("percent-of: an 8.25% sales tax on $59.99 and a 20% tip on $85", () => {
  near(computePercentOf({ percent: 8.25, number: 59.99 }).part, 4.9491750);
  near(computePercentOf({ percent: 20, number: 85 }).increased, 102);
});

test("percent-of: up then down by the same percent does not return the start", () => {
  const up = computePercentOf({ percent: 15, number: 240 }).increased;
  near(computePercentOf({ percent: 15, number: up }).decreased, 234.6);
});

test("percent-of: a missing value is refused", () => {
  assert.ok("error" in computePercentOf({ percent: 15 }));
  assert.ok("error" in computePercentOf({ number: 240 }));
});
