import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery, inputLabels } from "../../mcp/catalog.mjs";
import { unitFromLabel } from "../../field-units.js";

// 2026-12-09, the fourth and last variant of the unit-in-label gap.
// unitFromLabel keeps only the first delimited segment of a parenthetical, and
// canonicalUnit refuses that segment whole -- so "(% of ARV)", "(% APR)" and
// "(% of flour)" showed their percent sign and still carried no unit. The
// symbol names the unit; the words after it only say what it is a percent OF.
// 60 fields across the catalog now read their unit. Labels like these are
// correct English and must NOT be reordered to "(%, of ARV)", so the fix is in
// the parser, restricted to the two SYMBOLS.

test("a percent sign followed by its scope reads as a percent", () => {
  for (const l of ["Selling cost (% of ARV)", "Interest rate (% APR)", "Salt (% of flour)",
                   "Target preload (% of yield)", "Urea grade (% N; 46 standard)",
                   "Hydrogen limit (% by volume; IFC / NFPA 1 = 1)"]) {
    assert.equal(unitFromLabel(l), "pct", JSON.stringify(l));
  }
  assert.equal(unitFromLabel("Selling costs ($ of basis)"), "usd");
});

// The three refusals that keep this from handing a number the wrong box.
test("a rate, a deferred unit and a bare letter are still refused", () => {
  // "per" or a slash in the segment means a rate: dollars a month is not dollars.
  assert.equal(unitFromLabel("Cost ($ per month)"), null);
  assert.equal(unitFromLabel("Rate ($/month)"), null);
  // "lb per ft" is a rate too, and "each" is not a unit -- this label keeps none.
  assert.equal(unitFromLabel("Rope weight (lb per ft, each)"), null);
  // A label that defers its unit to another field never names one.
  assert.equal(unitFromLabel("Quantity of work (same unit as the rate below: sq ft)"), null);
  // Only % and $. A leading LETTER stays ambiguous -- "(A)" is as often a table
  // subsection as amperes, "(g)" grams or gravity -- and is handled elsewhere.
  assert.equal(unitFromLabel("RV demand factor from Table 551.73(A)"), null);
});

test("a question giving a percent fills the box it belongs in", async () => {
  const bakers = await answerQuery({ query: "bakers percentage 2 percent salt" });
  assert.equal(bakers.id, "bakers-percentage");
  assert.equal(Number(bakers.inputs.salt_pct), 2);

  const shot = await answerQuery({ query: "shotcrete rebound loss 15 percent" });
  assert.equal(shot.id, "shotcrete-rebound-quantity");
  assert.equal(Number(shot.inputs.rebound_pct), 15);
});

// npk-blend gains FOUR percent fields from this change and labor-burden-rate,
// bakers-percentage, commission-split and seven others gain two each. That is
// allowed: a same-unit pair is the normal case here, not a defect (1,727 tiles
// hold one). The authority on whether any of them misassigns is the
// worked-example gate in query-fill-wrong-zero.test.js, which stayed at 0
// wrong values through this change.
test("the tiles that gained several percent fields still resolve each one", async () => {
  for (const [id, keys] of [
    ["npk-blend", ["urea_n_pct", "dap_n_pct", "dap_p_pct", "mop_k_pct"]],
    ["labor-burden-rate", ["wc_pct", "liab_pct"]],
    ["commission-split", ["total_commission_percent", "side_share_percent"]],
  ]) {
    const labels = await inputLabels(id);
    for (const k of keys) assert.equal(unitFromLabel(labels[k]), "pct", `${id}.${k} is ${JSON.stringify(labels[k])}`);
  }
});
