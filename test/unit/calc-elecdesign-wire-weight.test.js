// spec-v2024 wire-weight, authored from NBS Handbook 100 Tables 5 and 17, not the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeWireWeight } from "../../calc-elecdesign.js";

const near = (a, b, rel) => Math.abs(a - b) <= rel * b;
test("wire-weight: NBS Handbook 100 Table 5 solid annealed copper, lb per 1,000 ft", () => {
  for (const [size, lb] of [["10", 31.43], ["8", 49.98], ["4", 126.3], ["1/0", 319.5], ["4/0", 640.5]]) {
    assert.ok(near(computeWireWeight({ size }).lb_per_1000ft, lb, 0.001), size);
  }
});
test("wire-weight: NBS Table 17 Class B stranded copper, lb per 1,000 ft", () => {
  for (const [size, lb] of [["8", 51.0], ["4", 129], ["1/0", 326], ["2/0", 411], ["4/0", 653], ["500", 1542], ["1000", 3086]]) {
    assert.ok(near(computeWireWeight({ size, construction: "stranded" }).lb_per_1000ft, lb, 0.002), size);
  }
});
test("wire-weight: aluminum is the density ratio of copper, and weight scales with length and count", () => {
  const cu = computeWireWeight({ size: "4/0" }), al = computeWireWeight({ size: "4/0", material: "aluminum" });
  assert.ok(near(al.lb_per_1000ft / cu.lb_per_1000ft, 2.705 / 8.89, 1e-12));
  // ASTM B400: 0.0975 lb/in^3; 4/0 is 0.16619 in^2, so 1,000 ft is 0.16619 x 12,000 x 0.0975 = 194.4 lb.
  assert.ok(near(al.lb_per_1000ft, 194.4, 0.003));
  assert.ok(near(computeWireWeight({ size: "12", length_ft: 250, conductors: 3 }).weight_lb, computeWireWeight({ size: "12" }).lb_per_1000ft * 0.75, 1e-12));
});
