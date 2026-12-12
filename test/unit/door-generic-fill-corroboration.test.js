import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// A fill proves a QUANTITY was asked about, never the SUBJECT (2026-12-12).
// One value that shares no word with a calculator's name used to corroborate
// the route by itself, so the commonest number a question carries -- people,
// hours, gallons, inches -- found a tile for questions the catalog has nothing
// to do with, and answered them with a confident number. A wrong answer is
// worse than no answer: each of these is NO_MATCH now.
const offCatalog = [
  ["how many hot dogs for 50 people", "heavy-object-floor-load"],
  ["how long is a 6 hour flight in minutes", "hos-math"],
  ["how many push ups in 10 minutes", "refrigerant-recovery-time"],
  ["how many beads for an 18 inch necklace", "wheel-offset-backspacing"],
  ["how much bleach for 5 gallons of laundry", "pool-chlorine-dose"],
  ["how much water for 2 cups of rice", null],
];
for (const [query, was] of offCatalog) {
  test(`one unnamed value does not route: "${query}"`, async () => {
    const r = await answerQuery({ query });
    assert.equal(r.status, "NO_MATCH", `${query} -> ${r.status} ${r.id}${was ? ` (was ${was})` : ""}`);
  });
}

// A roof pitch is not a ramp: the single 6 in rise used to point at the ADA
// ramp tile.
test("a roof that rises 6 inches in 12 does not point at an ADA ramp", async () => {
  const r = await answerQuery({ query: "roof that rises 6 inches for every 12" });
  assert.notEqual(r.id, "ada-ramp-slope");
});

// Two values together are a question's shape and still corroborate with no
// word of the name in the question.
test("two values with no name word still answer", async () => {
  const a = await answerQuery({ query: "how much will 25000 grow at 7 percent for 20 years" });
  assert.equal(a.status, "OK");
  assert.equal(a.id, "compound-interest");
  const b = await answerQuery({ query: "how many watts does a 12v 10 amp load draw" });
  assert.equal(b.status, "OK");
  assert.equal(b.id, "ohms-law");
});

// One value beside a word of the name still answers.
test("one value beside a name word still answers", async () => {
  const r = await answerQuery({ query: "how many square feet of sod for a 40 by 50 lawn" });
  assert.notEqual(r.status, "NO_MATCH");
});

// Real phrasings that leaned on the single unnamed value now carry a curated
// term, or are read with the figure out of the curated phrase.
const backed = [
  ["how much does 10 gallons of water weigh in a fish tank", "liquid-weight"],
  ["how many tons of ac for 2000 square feet", "manual-j-cooling"],
  ["how many gallons of gas for 400 miles", "mileage-cost"],
  ["how much stain for a 12x16 deck", "paint-coverage"],
  ["what size beam for a 12 ft span", "header-sizing"],
];
for (const [query, id] of backed) {
  test(`a real phrasing keeps its tile: "${query}"`, async () => {
    const r = await answerQuery({ query });
    assert.equal(r.id, id, `${query} -> ${r.status} ${r.id}`);
  });
}

// A plural word of a name is met by its singular (2026-12-12): "how far can a
// 2x12 span" names Lumber Spans, which the website already ranked first while
// the door answered NO_MATCH. Never a unit word ("Hours of Service" is not
// named by "a 6 hour flight"), and never for the one-value check, where
// "Sod Takeoff (Slabs and Pallets)" met by "slab" took a texture question.
test("a singular names a plural name word", async () => {
  const a = await answerQuery({ query: "how far can a 2x12 span" });
  assert.equal(a.id, "lumber-spans");
  assert.equal(a.inputs.nominal_size, "2x12");
  const b = await answerQuery({ query: "how much weight can a 2x10 span 12 ft" });
  assert.equal(b.id, "lumber-spans");
});

test("a unit singular does not name a tile, nor one slab a sod takeoff", async () => {
  assert.equal((await answerQuery({ query: "how long is a 6 hour flight in minutes" })).status, "NO_MATCH");
  assert.notEqual((await answerQuery({ query: "how much texture for a 20 by 30 slab" })).id, "sod-takeoff");
});

test("a header for a 12 ft span is a header, not a joist span", async () => {
  const r = await answerQuery({ query: "what size header for a 12 ft span" });
  assert.equal(r.id, "header-sizing");
  assert.equal(Number(r.inputs.header_span_ft), 12);
});
