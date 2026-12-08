// "$5,000 AT 5% COMPOUNDED FOR 10 YEARS" IS ANSWERED (2026-12-08).
//
// The door left the $5,000 unread: compound interest has two dollar fields,
// the starting amount and the monthly addition, so unit agreement had no
// single home for it. And the monthly addition was marked required, because
// blanking it zeroes one output, though its label says "0 for none". Now:
// a dollar amount with no "a month" beside it goes to the one dollar field
// that does not recur; "$100 a month" fills the monthly one; "compounded
// annually" (or yearly, semi-annually) sets the option it names; and a field
// whose label says zero means none is not required for zeroing what it feeds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { queryFill } from "../../query-fill.js";
import { answerQuery } from "../../mcp/catalog.mjs";

const rows = JSON.parse(readFileSync(new URL("../../data/fields/r.json", import.meta.url))).tiles["compound-interest"];

test("a lump sum fills the starting amount, not the monthly addition", () => {
  const f = queryFill("what is $5,000 at 5% compounded for 10 years", rows).filled;
  assert.equal(f.principal, "5000");
  assert.equal(f.monthly_contribution, undefined);
});

test("'$100 a month' fills the monthly addition without choosing monthly compounding", () => {
  const f = queryFill("$5,000 at 5% for 10 years with $100 a month", rows).filled;
  assert.equal(f.principal, "5000");
  assert.equal(f.monthly_contribution, "100");
  assert.equal(f.compounding, undefined);
});

test("'compounded annually' / 'yearly' / 'semi-annually' set the option", () => {
  assert.equal(queryFill("$10,000 at 6% for 20 years compounded annually", rows).filled.compounding, "annual");
  assert.equal(queryFill("$1,000 at 4% compounded yearly for 5 years", rows).filled.compounding, "annual");
  assert.equal(queryFill("$1,000 at 4% compounded semi-annually for 5 years", rows).filled.compounding, "semiannual");
});

test("the monthly addition (0 for none) is not a required field", () => {
  const add = rows.find((r) => r.d === "monthly_contribution");
  assert.equal(add.r, undefined);
});

test("door: '$5,000 at 5% compounded for 10 years' answers", async () => {
  const r = await answerQuery({ query: "what is $5,000 at 5% compounded for 10 years" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "compound-interest");
  assert.equal(Number(r.inputs.principal), 5000);
  // 5,000 x (1 + 0.05/12)^120 = 8,235.05
  assert.ok(Math.abs(r.result.future_value - 8235.05) < 0.01, String(r.result.future_value));
});

test("door: 'compounded annually' is not answered as monthly", async () => {
  const r = await answerQuery({ query: "$10,000 at 6% for 20 years compounded annually" });
  assert.equal(r.inputs.compounding, "annual");
  // 10,000 x 1.06^20 = 32,071.35
  assert.ok(Math.abs(r.result.future_value - 32071.35) < 0.01, String(r.result.future_value));
});
