import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// The open items left after batch 93 (2026-12-15).

// Each box named BEFORE its figure: "lwt 44 gpm 240" gave 44 the unit gpm, so
// the flow box took the leaving 44 and the 240 went unread.
// 240 x 500 x (54 - 44) = 1,200,000 BTU/hr = 100 tons.
test("ewt 54 lwt 44 gpm 240 reads each figure by the name before it", async () => {
  const r = await answerQuery({ query: "chiller tonnage ewt 54 lwt 44 gpm 240" });
  assert.equal(r.id, "chiller-tons");
  assert.equal(r.status, "OK");
  assert.equal(r.inputs.gpm, 240);
  assert.equal(r.inputs.ewt_F, 54);
  assert.equal(r.inputs.lwt_F, 44);
  assert.equal(r.result.tons, 100);
  // "tons" further back no longer takes the entering 54 as nameplate tons.
  const tons = await answerQuery({ query: "chiller tons ewt 54 lwt 44 gpm 240" });
  assert.equal(tons.inputs.ewt_F, 54);
  assert.equal(tons.inputs.nameplate_tons, null);
  // A figure named after it is unchanged: "240 gpm" is still the flow.
  const unit = await answerQuery({ query: "chiller tons 240 gpm entering 54 f leaving 44 f" });
  assert.equal(unit.inputs.gpm, 240);
  assert.equal(unit.inputs.ewt_F, 54);
});

// The subject is the chiller: the cooling tower ranked first and asked for a
// wet bulb it does not need. 240 x 500 x 10 = 1,200,000 BTU/hr = 100 tons.
test("a chiller's tons are not a cooling tower's", async () => {
  const r = await answerQuery({ query: "how many tons is a chiller at 240 gpm 54 f entering 44 f leaving" });
  assert.equal(r.id, "chiller-tons");
  assert.equal(r.status, "OK");
  assert.equal(r.result.tons, 100);
  // A cooling tower question stays on the cooling tower.
  const tower = await answerQuery({ query: "how many tons is a cooling tower at 300 gpm 95 f entering 85 f leaving" });
  assert.equal(tower.id, "cooling-tower");
});

// A log's measurements set aside, "log weigh" and "tree weigh" are curated
// phrases; the log tile asks for the top diameter it still needs.
test("a log or tree with its measurements reaches the log weight tile", async () => {
  const log = await answerQuery({ query: "how much does an 18 inch log 20 ft long weigh" });
  assert.equal(log.id, "log-limb-weight");
  assert.equal(log.inputs.butt_dia_in, "18");
  assert.equal(log.inputs.length_ft, "20");
  assert.ok(log.missing.some((m) => m.key === "top_dia_in"));
  const tree = await answerQuery({ query: "how much does a 24 inch oak tree 40 feet tall weigh" });
  assert.equal(tree.id, "log-limb-weight");
  assert.equal(tree.inputs.butt_dia_in, "24");
  assert.notEqual(tree.status, "OK");
  const trunk = await answerQuery({ query: "what does a 24 inch tree trunk weigh" });
  assert.equal(trunk.id, "log-limb-weight");
  assert.equal(trunk.inputs.butt_dia_in, "24");
  assert.notEqual(trunk.status, "OK");
  // Not every sized thing is a log.
  assert.equal((await answerQuery({ query: "how much does a 6 ft tall man weigh" })).status, "NO_MATCH");
});

// 100 x 2 x 1 = 200 ft3 / 27 = 7.41 yd3; 8.15 with the 10% default waste.
test("yards for a footing is the concrete footing volume", async () => {
  const r = await answerQuery({ query: "how many yards for a 100 ft footing 2 ft wide 1 ft deep" });
  assert.equal(r.id, "concrete");
  assert.equal(r.status, "OK");
  assert.equal(r.inputs.shape, "footing");
  assert.equal(r.result.cubic_feet, 200);
  assert.ok(Math.abs(r.result.cubic_yards - 200 / 27) < 1e-9);
});

// A full water heater is its tank plus its water, and no calculator holds a
// heater's dry weight: the water alone (417 lb) would understate it.
test("a full water heater's weight is not answered from its water", async () => {
  assert.equal((await answerQuery({ query: "how much does a 50 gallon water heater weigh full" })).status, "NO_MATCH");
});
