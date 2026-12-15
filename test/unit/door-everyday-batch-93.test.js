import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";

// The five wrong answers left open after batch 92 (2026-12-15).

// A tree's weight is not its root ball's: "24 inch" was unread on the log tile
// (a butt and a top diameter tied), so the door took the root ball's caliper
// and answered 198 tons of soil.
test("a tree's one diameter is its butt, and the tree is weighed as a log", async () => {
  const r = await answerQuery({ query: "how much does a 24 inch oak tree weigh" });
  assert.equal(r.id, "log-limb-weight");
  assert.equal(r.inputs.butt_dia_in, "24");
  assert.notEqual(r.status, "OK");
  // Two diameters stay where they were written.
  const two = await answerQuery({ query: "log weight butt diameter 16 in top diameter 12 in length 8 ft" });
  assert.equal(two.inputs.butt_dia_in, 16);
  assert.equal(two.inputs.top_dia_in, 12);
});

// A breaking strength in tons is a force, not a weight: "what does 1/2 inch
// wire rope weigh" answered 11.5 tons MBS.
test("a weight question is not answered by a breaking strength", async () => {
  for (const q of ["what does 1/2 inch wire rope weigh", "how much does a 1/2 inch wire rope weigh per foot"]) {
    assert.equal((await answerQuery({ query: q })).status, "NO_MATCH", q);
  }
  // The strength question itself still answers: 46 x 0.5^2 = 11.5 tons.
  const s = await answerQuery({ query: "breaking strength of 1/2 inch wire rope" });
  assert.equal(s.id, "wire-rope-strength");
  assert.equal(s.result.mbs_tons, 11.5);
});

// "installed at 50 f" is the install temperature: 200 ft x 12 x 6.5e-6 x 300 F
// = 4.68 in of growth, half of it cold-sprung.
test("installed at names the install temperature", async () => {
  const r = await answerQuery({ query: "pipe cold spring 200 ft steel operating at 350 f installed at 50 f" });
  assert.equal(r.id, "pipe-cold-spring");
  assert.equal(r.inputs.install_temp_f, 50);
  assert.equal(r.inputs.operating_temp_f, 350);
  assert.ok(Math.abs(r.result.thermal_growth_in - 4.68) < 1e-9);
  const back = await answerQuery({ query: "pipe cold spring 200 ft steel 350 f operating 50 f installed" });
  assert.equal(back.inputs.install_temp_f, 50);
  assert.equal(back.inputs.operating_temp_f, 350);
});

// Each figure named by the word after it: 240 x 500 x (54 - 44) = 1,200,000
// BTU/hr = 100 tons. The entering box took the leaving 44.
test("54 f entering 44 f leaving fills entering 54 and leaving 44", async () => {
  const r = await answerQuery({ query: "chiller tons 54 f entering 44 f leaving 240 gpm" });
  assert.equal(r.id, "chiller-tons");
  assert.equal(r.inputs.ewt_F, 54);
  assert.equal(r.inputs.lwt_F, 44);
  assert.equal(r.result.tons, 100);
  // Named before each figure, unchanged.
  const fwd = await answerQuery({ query: "chiller tons 240 gpm entering 54 f leaving 44 f" });
  assert.equal(fwd.inputs.ewt_F, 54);
  assert.equal(fwd.inputs.lwt_F, 44);
});

// A sheet size written before the board: 4 x 12 x 1.6 = 76.8 lb for 1/2 in,
// and 10 sheets of 5/8 at 2.2 = 1,056 lb.
test("a 4x12 before the board is the sheet size", async () => {
  const r = await answerQuery({ query: "how much does 4x12 drywall weigh" });
  assert.equal(r.inputs.sheet_width_ft, 4);
  assert.equal(r.inputs.sheet_length_ft, 12);
  const ten = await answerQuery({ query: "weight of 10 sheets of 4x12 5/8 drywall" });
  assert.equal(ten.inputs.sheets, 10);
  assert.equal(ten.inputs.sheet_length_ft, 12);
  assert.ok(Math.abs(ten.result.weight_lb_total - 1056) < 1e-6);
  const half = await answerQuery({ query: "how much does a 4x12 1/2 inch sheet of drywall weigh" });
  assert.equal(half.inputs.surface_weight_psf, 1.6);
  assert.ok(Math.abs(half.result.weight_lb_per_sheet - 76.8) < 1e-6);
});

// Found by the adversarial pass: OSB and MDF weighed at plywood's 36 lb/ft3.
// 32 ft2 x (0.71875 / 12) ft x 42 = 80.5 lb; 7/16 OSB 32 x 0.4375/12 x 42 = 49 lb.
test("an OSB or MDF sheet weighs at its own density", async () => {
  const osb = await answerQuery({ query: "how much does a 4x8 sheet of osb weigh" });
  assert.equal(osb.id, "wood-panel-weight");
  assert.equal(osb.inputs.density_pcf, 42);
  assert.ok(Math.abs(osb.result.weight_lb_per_sheet - 80.5) < 0.01);
  const thin = await answerQuery({ query: "weight of 10 sheets of 7/16 osb" });
  assert.ok(Math.abs(thin.result.weight_lb_total - 490) < 0.01);
  assert.equal((await answerQuery({ query: "how much does a 4x8 sheet of mdf weigh" })).inputs.density_pcf, 48);
  // Plywood keeps the box's own 36: 69 lb.
  const ply = await answerQuery({ query: "how much does a 4x8 sheet of plywood weigh" });
  assert.ok(!("density_pcf" in ply.inputs));
  assert.ok(Math.abs(ply.result.weight_lb_per_sheet - 69) < 0.01);
});

// The trade initials: "54 f ewt 44 f lwt" put 54 in the nameplate tons.
test("ewt and lwt name the entering and leaving temperatures", async () => {
  const r = await answerQuery({ query: "chiller tons 54 f ewt 44 f lwt 240 gpm" });
  assert.equal(r.inputs.ewt_F, 54);
  assert.equal(r.inputs.lwt_F, 44);
  assert.ok(!(r.inputs.nameplate_tons > 0));
});
