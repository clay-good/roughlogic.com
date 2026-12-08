// EVERYDAY QUESTIONS, BATCH 52 (2026-12-08): a beam for a span, trip gallons
// with no fuel price, a paver patio's plan, fence posts counted, and a propane
// tank on a heater.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { normalizeQuery, rankTools } from "../../search-discovery.js";
import { TOOLS } from "../../tools-data.js";
import { readFileSync } from "node:fs";

const aliases = JSON.parse(readFileSync(new URL("../../data/search/aliases.json", import.meta.url), "utf8")).aliases;

test("ranker: a curated phrase still wins with one quantity written inside it", () => {
  const top = rankTools(normalizeQuery("what size beam for a 12 ft span").tokens, TOOLS, aliases, { limit: 1 })[0];
  assert.equal(top.tool.id, "header-sizing");
  // ...but not when dropping the values leaves another tile's one-word alias.
  const amps = rankTools(normalizeQuery("how many amps is 3000 watts at 240 volts").tokens, TOOLS, aliases, { limit: 1 })[0];
  assert.notEqual(amps.tool.id, "header-sizing");
});

test("door: a beam for a 12 ft span fills the span and asks the load", async () => {
  const r = await answerQuery({ query: "what size beam for a 12 ft span" });
  assert.equal(r.id, "header-sizing");
  assert.equal(Number(r.inputs.header_span_ft), 12);
});

test("door: gallons for a trip need no fuel price", async () => {
  const r = await answerQuery({ query: "how much gas for a 500 mile trip at 25 mpg" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "mileage-cost");
  assert.equal(r.result.gallons, 20);
  assert.equal(r.result.fuel_cost, null);
});

test("door: a 10x10 paver patio is the patio's plan, not the paver's size", async () => {
  const r = await answerQuery({ query: "how much sand for a 10x10 paver patio" });
  assert.equal(r.id, "paver-patio");
  assert.equal(Number(r.inputs.area_sqft), 100);
  assert.equal(r.inputs.paver_length_in, undefined);
});

test("door: 10 fence posts are 10 post holes; a propane tank on a heater", async () => {
  const p = await answerQuery({ query: "how much concrete for 10 fence posts" });
  assert.equal(p.id, "post-hole-concrete");
  assert.equal(Number(p.inputs.num_posts), 10);
  const t = await answerQuery({ query: "how many hours until a 20 lb propane tank runs out on a 40000 btu heater" });
  assert.equal(t.id, "propane-run-time");
  assert.equal(Number(t.inputs.connected_load_btuh), 40000);
});
