// Crane power-line clearance: value-pin (calc-riggingfield.js).
//
// computeCranePowerLineClearance: 29 CFR 1926.1408/1409. Table A minimum clearances by voltage: <=50 kV -> 10
//   ft, <=200 -> 15, <=350 -> 20, <=500 -> 25, <=750 -> 35, <=1000 -> 45. The default is 20 ft only up to 350
//   kV; above that it is 50 ft, and over 1,000 kV there is no default number. Deenergized-and-grounded needs no
//   clearance. Expected values authored from the published table, not read from the code. Only the generic
//   sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCranePowerLineClearance as compute } from "../../calc-riggingfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Table A at 13.8 kV distribution needs 10 ft, saving 10 ft over the default", () => {
  const r = compute({ option: "table-a", voltage_kv: 13.8, actual_clearance_ft: 12 });
  assert.equal(r.table_a_ft, 10, "<=50 kV -> 10 ft");
  assert.equal(r.required_clearance_ft, 10);
  assert.equal(r.default_clearance_ft, 20, "the default up to 350 kV");
  assert.equal(r.table_a_saving_ft, 10, "determining voltage buys back 10 ft");
  assert.equal(r.clearance_ok, true, "12 ft > 10 ft required");
});

test("above 350 kV the default climbs to 50 ft, not the carried 20", () => {
  const r = compute({ option: "default", voltage_kv: 500, actual_clearance_ft: 30 });
  assert.equal(r.default_clearance_ft, 50, "500 kV default is 50 ft");
  assert.equal(r.required_clearance_ft, 50);
  assert.equal(r.clearance_ok, false, "30 ft short");
  assert.ok(near(r.clearance_shortfall_ft, 20), "short by 20 ft");
});

test("Table A at 500 kV is 25 ft", () => {
  const r = compute({ option: "table-a", voltage_kv: 500, actual_clearance_ft: 30 });
  assert.equal(r.table_a_ft, 25);
  assert.equal(r.clearance_ok, true, "30 ft clears 25 ft");
});

test("deenergized and grounded needs no clearance", () => {
  const r = compute({ option: "deenergized", actual_clearance_ft: 0 });
  assert.equal(r.required_clearance_ft, 0);
  assert.equal(r.passes, true);
});

test("no voltage entered assumes the 20 ft default applies", () => {
  const r = compute({ option: "default", actual_clearance_ft: 25 });
  assert.equal(r.default_assumed, true);
  assert.equal(r.required_clearance_ft, 20);
});
