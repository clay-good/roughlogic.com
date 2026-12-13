import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// Probing 60 everyday trade questions on both doors, 2026-12-12.

// A sized figure inside a curated phrase: an area and a heat rating read like
// a length does.
test("an area or a btu rating inside a curated phrase", async () => {
  assert.equal((await answerQuery({ query: "how many solar panels to power a 2000 sq ft house" })).id, "pv-array-sizing");
  assert.equal((await answerQuery({ query: "how much propane does a 100000 btu furnace use per hour" })).id, "fuel-burn-rate"); // spec-v2070
  assert.equal((await answerQuery({ query: "what size furnace for a 2000 sq ft house in minnesota" })).id, "manual-j-heating");
});

// "air changes per hour" is the name of a calculator; it pointed at the fire
// service's smoke ejector.
test("air changes per hour reach the ACH calculator", async () => {
  assert.equal((await answerQuery({ query: "how many air changes per hour for a bathroom fan" })).id, "air-changes-hour");
  assert.equal((await answerQuery({ query: "smoke ejector cfm for a 2000 sq ft room" })).id, "smoke-ejector-cfm");
});

const phrased = [
  ["how many plants for a 10 foot hedge", "plant-spacing-count"],
  ["how many bags of concrete per fence post", "post-hole-concrete"],
  ["what size tow vehicle for a 7000 lb trailer", "tow-payload-check"],
];
for (const [query, id] of phrased) {
  test(`reaches its calculator: "${query}"`, async () => {
    const r = await answerQuery({ query });
    assert.equal(r.id, id, `${query} -> ${r.status} ${r.id}`);
  });
}
