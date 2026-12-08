// EVERYDAY QUESTIONS, BATCH 56 (2026-12-08): "how fast is X in Y" as a unit
// conversion, a pump by its flow and head, a right triangle's hypotenuse, and
// a head in feet that once filled a pipe diameter.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { queryFill } from "../../query-fill.js";

test("door: 'how fast is 100 km/h in mph' is a unit conversion", async () => {
  const r = await answerQuery({ query: "how fast is 100 km/h in mph" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "unit-converter");
  assert.deepEqual([r.inputs.category, r.inputs.from, r.inputs.to], ["speed", "km/h", "mph"]);
  const kg = await answerQuery({ query: "how heavy is 50 kg in pounds" });
  assert.equal(kg.inputs.to, "lb");
});

test("door: a pump by its flow and head reaches pump sizing", async () => {
  const r = await answerQuery({ query: "what size pump for 10 gpm at 50 feet" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "pump-sizing");
  assert.equal(r.inputs.flow_gpm, 10);
  assert.equal(r.inputs.total_dynamic_head_ft, 50);
});

test("door: the hypotenuse of a 3 4 triangle is 5", async () => {
  const r = await answerQuery({ query: "what is the hypotenuse of a 3 4 triangle" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "layout-squaring");
  assert.equal(r.result.ideal_diagonal, 5);
});

test("fill: feet do not become an inch diameter unless a diameter is said", () => {
  const rows = [
    { d: "gpm", l: "Pump flow", k: "number", u: "gpm", r: 1 },
    { d: "id_in", l: "Force-main inside diameter", k: "number", u: "in", r: 1 },
  ];
  const head = queryFill("what size pump for 10 gpm at 50 feet", rows);
  assert.equal(head.filled.id_in, undefined);
  const dia = queryFill("scour velocity 300 gpm in a 0.5 ft diameter force main", rows);
  assert.equal(dia.filled.id_in, "6");
});
