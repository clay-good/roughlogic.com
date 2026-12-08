// EVERYDAY QUESTIONS, BATCH 50 (2026-12-08): a stick sized with its length
// ("2x4x8"), a plural "2x4s", a room "12 by 15", a mortgage sum beside tax and
// insurance boxes, a percent off a dollar figure, a deck's plan for its boards,
// a bathroom floor's area, a household's head count, and an EV charger.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery, run } from "../../mcp/catalog.mjs";

test("door: 2x4x8 is a 2x4 eight feet long, for its weight and its board feet", async () => {
  const w = await answerQuery({ query: "weight of 20 2x4x8 studs" });
  assert.equal(w.id, "lumber-weight");
  assert.deepEqual([w.inputs.pieces, w.inputs.thickness_in, w.inputs.width_in, w.inputs.length_ft].map(Number), [20, 1.5, 3.5, 8]);
  const s = await answerQuery({ query: "how much do 20 2x4s weigh" });
  assert.equal(s.id, "lumber-weight");
  assert.equal(Number(s.inputs.pieces), 20);
  const bf = await answerQuery({ query: "how many board feet in a 2x6x12" });
  assert.equal(bf.status, "OK");
  assert.equal(bf.id, "board-footage");
  // 2 x 6 x 12 / 12 = 12 board feet.
  assert.deepEqual([bf.inputs.thickness_in, bf.inputs.width_in, bf.inputs.length_ft].map(Number), [2, 6, 12]);
});

test("door: square feet in a 12 by 15 room", async () => {
  const r = await answerQuery({ query: "how many square feet in a 12 by 15 room" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "square-footage");
  assert.deepEqual([r.inputs.length_ft, r.inputs.width_ft].map(Number), [12, 15]);
});

test("door: a mortgage sum lands in the loan box beside the tax and insurance boxes", async () => {
  const r = await answerQuery({ query: "what is my monthly mortgage payment on 300000 at 7 percent for 30 years" });
  assert.equal(r.id, "piti");
  assert.equal(Number(r.inputs.principal), 300000);
  assert.equal(Number(r.inputs.apr_percent), 7);
  assert.equal(Number(r.inputs.term_years), 30);
});

test("door: a percent off a dollar figure", async () => {
  const r = await answerQuery({ query: "what is 20 percent off 80 dollars" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "percent-of");
  assert.equal(r.inputs.number, 80);
});

test("door: a pool filled by a garden hose", async () => {
  const r = await answerQuery({ query: "how long to fill a 10000 gallon pool with a garden hose" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "hose-fill-time");
  assert.equal(Number(r.inputs.volume_gal), 10000);
});

test("door: deck boards for a 12x16 deck run the long way; the blank joist spacing is asked, not assumed", async () => {
  const r = await answerQuery({ query: "how many deck boards for a 12x16 deck" });
  assert.equal(r.id, "deck-board-takeoff");
  assert.deepEqual([r.inputs.deck_width_ft, r.inputs.deck_length_ft].map(Number), [12, 16]);
  // The page's 16 in is a whenBlank the door does not report as a default
  // (check-blank-defaults.mjs), so the door asks rather than assume it.
  assert.equal(r.status, "MISSING_INPUTS");
  assert.ok(r.missing.some((m) => m.key === "joist_spacing_in"));
  const s = await run({ id: "deck-board-takeoff", inputs: { ...r.inputs, joist_spacing_in: 16 } });
  // ceil((144 + 0.25) / 5.75) = 26 boards; ceil(16 x 12 / 16) + 1 = 13 joists.
  assert.equal(s.result.boards, 26);
  assert.equal(s.result.joists, 13);
});

test("door: tile for a bathroom floor takes the floor's area", async () => {
  const r = await answerQuery({ query: "how many tiles for a 10x12 bathroom floor with 12 inch tiles" });
  assert.equal(r.id, "tile-count");
  assert.equal(Number(r.inputs.area_ft2), 120);
});

test("door: a 4 person family is the head count", async () => {
  const r = await answerQuery({ query: "how much water should a 4 person family use per day" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "household-water-use");
  assert.equal(Number(r.inputs.people), 4);
});

test("door: a 7 kW charger is the EVSE, and from 20 to 80 percent is the charge window", async () => {
  const a = await answerQuery({ query: "how long to charge a 75 kwh tesla on a 7 kw charger" });
  assert.equal(a.status, "OK");
  assert.equal(a.id, "ev-charge-time");
  assert.equal(Number(a.inputs.evse_power_kw), 7);
  assert.equal(a.inputs.onboard_charger_kw, undefined);
  const b = await answerQuery({ query: "how long to charge a 60 kwh battery from 20 to 80 percent with an 11 kw charger" });
  assert.deepEqual([b.inputs.battery_capacity_kwh, b.inputs.start_soc_pct, b.inputs.target_soc_pct, b.inputs.evse_power_kw].map(Number), [60, 20, 80, 11]);
});
