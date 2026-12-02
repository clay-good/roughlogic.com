// ACI 305.1 fresh-concrete temperature (heat balance): value-pin (calc-concrete.js).
//
// computeFreshConcreteTemp is the ACI 305.1 mass-and-specific-heat average:
// T = [0.22(Ta Wa + Tc Wc) + Tw Ww + Ta Wwa] / [0.22(Wa + Wc) + Ww + Wwa],
// solids (cement, aggregate) weighted by specific heat ~0.22 Btu/lb-F, water by
// 1.0, and the aggregate free moisture riding at the aggregate temperature Ta.
// Only the generic bounds sweeps drove it; no test pinned the values. These are
// the ACI 305.1 heat-balance equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFreshConcreteTemp } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { agg_weight_lb: 3000, agg_temp_f: 80, cement_weight_lb: 564, cement_temp_f: 150, water_weight_lb: 240, water_temp_f: 70, agg_moisture_weight_lb: 60 };

test("Example batch: the full heat-balance average", () => {
  const r = computeFreshConcreteTemp(EX);
  const num = 0.22 * (80 * 3000 + 150 * 564) + 70 * 240 + 80 * 60;
  const den = 0.22 * (3000 + 564) + 240 + 60;
  assert.ok(near(r.concrete_temp_f, num / den), "T = heat-balance average");
  assert.ok(Math.abs(r.concrete_temp_f - 85.80) < 0.01, `T ~85.80 F, got ${r.concrete_temp_f}`);
  assert.equal(r.hot, false, "85.8 F is below the ~90 F ceiling");
});

test("All ingredients at one temperature give that temperature exactly", () => {
  // self-consistency: the weighted average of a constant is the constant, for any
  // weights, which pins the balance structure independent of the 0.22 constant.
  const r = computeFreshConcreteTemp({ agg_weight_lb: 3000, agg_temp_f: 72, cement_weight_lb: 564, cement_temp_f: 72, water_weight_lb: 240, water_temp_f: 72, agg_moisture_weight_lb: 60 });
  assert.ok(near(r.concrete_temp_f, 72), "uniform 72 F -> 72 F");
});

test("The free aggregate moisture rides at the aggregate temperature, not the mix-water temperature", () => {
  // hot aggregate (120 F) carries hot surface moisture; the balance credits Wwa at Ta.
  const base = { agg_weight_lb: 3000, agg_temp_f: 120, cement_weight_lb: 564, cement_temp_f: 120, water_weight_lb: 240, water_temp_f: 50, agg_moisture_weight_lb: 100 };
  const r = computeFreshConcreteTemp(base);
  const num = 0.22 * (120 * 3000 + 120 * 564) + 50 * 240 + 120 * 100;
  const den = 0.22 * (3000 + 564) + 240 + 100;
  assert.ok(near(r.concrete_temp_f, num / den), "moisture term is Ta*Wwa, weighted 1.0 in the denominator");
  // if the moisture were (wrongly) at the 50 F mix-water temp the result would be lower
  const wrong = (0.22 * (120 * 3000 + 120 * 564) + 50 * 240 + 50 * 100) / den;
  assert.ok(r.concrete_temp_f > wrong + 1, "crediting moisture at Ta reads warmer than at Tw");
});

test("Water carries ~1/0.22 the leverage of cement, pound for pound", () => {
  // dT/dTw = Ww/den; dT/dTc = 0.22*Wc/den. Equal weights -> ratio 1/0.22 ~ 4.545.
  const base = { agg_weight_lb: 3000, agg_temp_f: 80, cement_weight_lb: 500, cement_temp_f: 100, water_weight_lb: 500, water_temp_f: 100, agg_moisture_weight_lb: 0 };
  const t0 = computeFreshConcreteTemp(base).concrete_temp_f;
  const dw = computeFreshConcreteTemp({ ...base, water_temp_f: 110 }).concrete_temp_f - t0;
  const dc = computeFreshConcreteTemp({ ...base, cement_temp_f: 110 }).concrete_temp_f - t0;
  assert.ok(near(dw / dc, 1 / 0.22, 1e-6), "a pound of mix water moves the batch 1/0.22 as much as a pound of cement");
});

test("Above 90 F the hot-weather flag is set", () => {
  const r = computeFreshConcreteTemp({ agg_weight_lb: 3000, agg_temp_f: 95, cement_weight_lb: 564, cement_temp_f: 150, water_weight_lb: 240, water_temp_f: 90, agg_moisture_weight_lb: 60 });
  assert.ok(r.concrete_temp_f > 90, "hot batch exceeds 90 F");
  assert.equal(r.hot, true, "hot flag set");
  // a batch just over the ceiling pins it at 90, not higher
  const edge = computeFreshConcreteTemp({ agg_weight_lb: 3000, agg_temp_f: 88, cement_weight_lb: 564, cement_temp_f: 120, water_weight_lb: 240, water_temp_f: 85, agg_moisture_weight_lb: 60 });
  assert.ok(Math.abs(edge.concrete_temp_f - 91.0) < 0.1, `edge batch ~91 F, got ${edge.concrete_temp_f}`);
  assert.equal(edge.hot, true, "91 F trips the ~90 F ceiling");
});

test("A missing temperature is refused, not read as zero", () => {
  assert.ok(computeFreshConcreteTemp({ ...EX, water_temp_f: null }).error, "blank mix-water temp refused");
  assert.ok(computeFreshConcreteTemp({ ...EX, agg_temp_f: "" }).error, "blank aggregate temp refused");
  assert.ok(computeFreshConcreteTemp({ ...EX, agg_weight_lb: 0 }).error, "zero aggregate weight refused");
  assert.ok(computeFreshConcreteTemp({ ...EX, water_weight_lb: 0 }).error, "zero mix-water weight refused");
  assert.ok(computeFreshConcreteTemp({ ...EX, agg_moisture_weight_lb: -5 }).error, "negative free moisture refused");
});
