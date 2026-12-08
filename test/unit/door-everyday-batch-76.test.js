// Five everyday questions reached no calculator at all, though the catalog has
// one for each: the website ranker put the right tile first in three of them and
// the agent door still said "no calculator matched", because the question
// carried no value to corroborate the route and no curated phrase to stand in
// for one. A phrase each is the whole fix.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

const ROUTES = [
  ["how deep should a fence post be for a 6 foot fence", "pole-embedment-depth"],
  ["how much propane does a generator use per hour", "generator-fuel-runtime"],
  ["how many solar panels to run a house", "pv-array-sizing"],
  ["what size mini split for a 400 square foot room", "manual-j-cooling"],
  ["how many watts to run a well pump", "generator-sizing"],
];

for (const [query, id] of ROUTES) {
  test(`"${query}" reaches ${id}`, async () => {
    const r = await answerQuery({ query });
    assert.equal(r.id, id, `reached ${r.id} with status ${r.status}`);
    assert.notEqual(r.status, "NO_MATCH");
  });
}

test("the mini-split question carries its room area into the cooling load", async () => {
  const r = await answerQuery({ query: "what size mini split for a 400 square foot room" });
  assert.equal(Number(r.inputs.floor_area_ft2), 400);
});
