// Two more trade questions that reached nothing: a footing for a point load,
// and a pulley for a speed change. Both calculators exist, and the curated
// phrases they carried ("footing size", "pulley belt length") are not how
// anybody asks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

test("a footing for a point load reaches Footing Area and reads the load", async () => {
  const r = await answerQuery({ query: "what size footing for a 2000 pound point load" });
  assert.equal(r.id, "footing-area", `reached ${r.id}`);
  assert.equal(Number(r.inputs.column_load_lb), 2000);
  // The soil class decides the bearing value, so it is right to ask for it.
  assert.equal(r.status, "MISSING_INPUTS");
});

test("naming the soil answers the footing question", async () => {
  const r = await answerQuery({ query: "what size footing for a 20000 lb column load on clay" });
  assert.equal(r.status, "OK", JSON.stringify(r).slice(0, 200));
  assert.equal(r.id, "footing-area");
  assert.equal(r.inputs.soil_class, "clay");
});

test("a pulley speed change reaches Belt Length and Pulley Speed", async () => {
  const r = await answerQuery({ query: "what size pulley for 1750 rpm to 1200 rpm" });
  assert.equal(r.id, "belt-pulley", `reached ${r.id}`);
  assert.notEqual(r.status, "NO_MATCH");
});
