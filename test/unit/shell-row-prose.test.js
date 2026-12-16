// A list input is a TABLE the reader fills in through labelled fields --
// air-receiver asks for "Tool 1 CFM" and "Tool 1 duty cycle (0 to 1)", never
// for JSON. The shell used to print the literal `[{"cfm":4,"duty_cycle":0.5}]`
// on 38 rows across 45 pages: unreadable, and not something any tile would
// accept pasted back. These pin the prose rendering that replaced it.
import test from "node:test";
import assert from "node:assert/strict";
import { exampleValue, exampleRows, groupThousands, answerNumber, rendererNumbers, sourceFormats, sourceNumbers } from "../../scripts/build-shells.mjs";

test("an array of flat rows reads as prose, not JSON", () => {
  assert.equal(
    exampleValue([{ cfm: 4, duty_cycle: 0.5 }, { cfm: 3, duty_cycle: 0.4 }]),
    "CFM 4, duty cycle 0.5; CFM 3, duty cycle 0.4");
  // AWG, not awg: `humanizeKey` consults the acronym list on a one-word key
  // as of 2026-09-01. This assertion pinned the older "awg", which was the
  // raw key falling through because the one-word path returned null for a
  // three-letter token before ever looking at the list.
  assert.equal(
    exampleValue([{ insulation: "THHN", awg: "12", count: 4 }]),
    "insulation THHN, AWG 12, count 4");
});

test("no worked-example value renders as a JSON literal", () => {
  for (const v of [[{ a: 1 }], [{ n: 0, e: 0 }, { n: 100, e: 0 }], [{ area: 1200, r: 17 }]]) {
    const out = exampleValue(v);
    assert.ok(!out.includes('"'), `rendered a quoted literal: ${out}`);
    assert.ok(!out.startsWith("[{"), `rendered a JSON array: ${out}`);
  }
});

test("a row too long to print keeps the first row and says how many follow", () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ azimuth_deg: i * 40, distance_ft: 100 + i }));
  const out = exampleValue(many);
  assert.match(out, /and 8 more$/);
  assert.ok(out.length <= 120, `degraded value is still ${out.length} chars`);
});

test("an array of bare values reads as the comma-separated list the field takes", () => {
  // These were left as JSON on the grounds that they are not a table of
  // labelled fields. True, but they are not JSON to the reader either:
  // `search-probability` ships its own box pre-filled with the string
  // "30, 40, 50" while the page printed `[30,40,50]`, a form that field would
  // not take as typed, and three more captions say "comma-separated" outright.
  assert.equal(exampleValue([30, 40, 50]), "30, 40, 50");
  assert.equal(exampleValue([12000, 17000, 17000]), "12000, 17000, 17000");
});

test("a bare object of scalars reads as one row of labelled fields", () => {
  assert.equal(exampleValue({ water_closet_private: 1, lavatory: 2 }),
    "water closet private 1, lavatory 2");
  // ...but only when the keys are field NAMES. `box-fill` is keyed by wire
  // size, where the key is data and "12 6" would read as nonsense.
  assert.match(exampleValue({ 12: 6 }), /^\{/);
});

test("shapes prose cannot read still fall back rather than guess", () => {
  // A nested row is not a table of flat fields; JSON is still honest for it.
  assert.match(exampleValue([{ a: { b: 1 } }]), /^\[/);
  // And a value that already contains the separator would be ambiguous read
  // back as a list.
  assert.match(exampleValue(["a,b", "c"]), /^\[/);
});

test("a boolean with no renderer wording still reads as a word, not a digit", async () => {
  // Some tiles publish a flag their renderer folds into a combined verdict line
  // and never prints on its own, so there are no words of the calculator's to
  // borrow: `gcwr-check` answered "Within both limits" with 1.
  //
  // The type comes from the COMPUTE, not from the digit on the page. A fixture
  // records a boolean as 0 or 1, and by render time the type is gone -- and `0`
  // is a legitimate count or factor on plenty of other rows, which is why this
  // cannot be inferred from the value. build-shells asks each tile what its
  // result keys actually are and passes the boolean ones in.
  const flags = new Set(["ok"]);
  assert.equal(exampleRows({ ok: { value: 1 } }, { ok: "Within both limits" }, null, null, null, flags),
    "      <li><span>Within both limits</span> <b>Yes</b></li>");
  assert.equal(exampleRows({ ok: { value: 0 } }, { ok: "Within both limits" }, null, null, null, flags),
    "      <li><span>Within both limits</span> <b>No</b></li>");

  // Without that signal the same 0 stays a 0: it could be a count.
  assert.match(exampleRows({ n: { value: 0 } }, { n: "Fixture units" }, null, null, null, undefined),
    /<b>0<\/b>/);
});

test("an answer groups thousands like the live calculator; an input, a year or an id does not", () => {
  // concrete-weight printed "Weight (lb) 40500" beside the renderer's own
  // "4,050 lb/yd³" (2026-12-15). fmt() in ui-fields.js groups from 1,000 up.
  assert.equal(groupThousands("40500"), "40,500");
  assert.equal(groupThousands("$20000"), "$20,000");
  assert.equal(groupThousands("-12000.5 ft"), "-12,000.5 ft");
  for (const same of ["999", "12.34567", "0.12345", "1e+21", "WPU10250115", "2026-04-15"]) {
    assert.equal(groupThousands(same), same);
  }
  const out = (o) => exampleRows(o, {}, null, null, null, undefined, true);
  assert.match(out({ weight_lb: { value: 40500 } }), /<b>40,500<\/b>/);
  assert.match(out({ conforming_year: { value: 2027 } }), /<b>2027<\/b>/, "a year is an identifier");
  // Rounded to the whole number as well: an answer of five whole digits
  // carries no decimals of its own (answerNumber, 2026-12-15).
  assert.match(out({ cover_soil_per_year: { value: 86666.7 } }), /<b>86,667<\/b>/, "a per-year quantity is not");
  assert.match(out({ series_id: { value: 12345 } }), /<b>12345<\/b>/);
  // "You enter" is what a reader types into a number box, which takes no comma.
  assert.match(exampleRows({ rope_lb: 128000 }, {}), /<b>128000<\/b>/);
});

// The "You get" rows print an answer the way the calculator does. Where the
// calculator's own formatter covers the number, the page uses its digits (and
// its "$"); where it does not, the page rounds the answer itself to four
// significant figures. It used to print six: "Dcie (%) 65.7895", "Bags before
// waste 10.6667", while the live tool showed 65.79 and 10.67 (2026-12-15).

test("an answer the page rounds itself keeps four significant figures", () => {
  assert.equal(answerNumber(65.78947368), 65.79);
  assert.equal(answerNumber(10.666666667), 10.67);
  assert.equal(answerNumber(0.0256111), 0.02561);
  assert.equal(answerNumber(0.000455), 0.000455, "a small figure keeps its leading zeros and its figures");
  assert.equal(answerNumber(-0.0100753), -0.01008);
});

test("the whole-number part is never rounded away", () => {
  assert.equal(answerNumber(23290.4), 23290, "not 23,300");
  assert.equal(answerNumber(1234.567), 1235);
  assert.equal(answerNumber(42), 42, "an integer is untouched");
  assert.equal(answerNumber(-0.00001), -0.00001);
});

test("only the You get side is rounded; You enter keeps what a reader types", () => {
  const inputs = exampleRows({ ratio_pct: 0.666667 }, { ratio_pct: "Ratio (%)" });
  assert.match(inputs, /<b>0\.666667<\/b>/);
  const outputs = exampleRows({ dcie_pct: { value: 65.78947 } }, { dcie_pct: "DCiE (%)" }, {}, {}, {}, null, true);
  assert.match(outputs, /<b>65\.79<\/b>/);
});

test("a figure the renderer prints wins over the page's own rounding, with its dollar sign", () => {
  const out = exampleRows({ recaptured: { value: 100000.4 } }, {}, {}, {}, {}, null, true, { recaptured: "$100,000" });
  assert.match(out, /<b>\$100,000<\/b>/);
  // "New loan ($)" over "$150,000" says the dollar twice.
  const loan = exampleRows({ new_loan_usd: { value: 150000 } }, { new_loan_usd: "New loan ($)" }, {}, {}, {}, null, true, { new_loan_usd: "$150000" });
  assert.match(loan, /<span>New loan<\/span> <b>\$150,000<\/b>/);
});

test("a line that shows several answers still yields each one's printed figure", () => {
  const schema = { outputs: [{ key: "rec", label: "Recaptured amount", format: (r) => "$" + r.recaptured.toFixed(0) + " at " + r.rate_applied_pct.toFixed(0) + "%" }] };
  const got = rendererNumbers(schema, { recaptured: 100000, rate_applied_pct: 25 }, ["recaptured", "rate_applied_pct"]);
  assert.deepEqual(got, { recaptured: "$100000", rate_applied_pct: "25" });
});

test("a figure rounded to nothing is not taken as the answer", () => {
  const schema = { outputs: [{ key: "x", label: "X", format: (r) => r.ratio.toFixed(0) + " to 1" }] };
  assert.deepEqual(rendererNumbers(schema, { ratio: 0.29 }, ["ratio"]), {});
});

test("a hand-written renderer's source states its digits and its dollar sign", () => {
  const src = `oC.textContent = "$" + fmt(res.cost_per_year, 2) + " per year"; oK.textContent = fmt(r.kwh, 1) + " kWh"; a = fmt(r.both, 1); b = fmt(r.both, 3);`;
  const f = sourceFormats(src);
  assert.deepEqual(f.cost_per_year, { dollar: "$", digits: 2 });
  assert.deepEqual(f.kwh, { dollar: "", digits: 1 });
  assert.equal(f.both, undefined, "a key formatted two ways is left alone");
  assert.deepEqual(sourceNumbers(f, { cost_per_year: 8.157, kwh: 96, both: 1 }, ["cost_per_year", "kwh", "both"]), { cost_per_year: "$8.16", kwh: "96" });
  assert.deepEqual(sourceNumbers({ k: { dollar: "$", digits: 0 } }, { k: -10000.2 }, ["k"]), { k: "-$10000" });
  // The tool's digits round an answer down; they never pad a clean one.
  assert.deepEqual(sourceNumbers({ k: { dollar: "", digits: 2 } }, { k: 18 }, ["k"]), { k: "18" });
  assert.deepEqual(sourceNumbers({ k: { dollar: "", digits: 4 } }, { k: 1.6 }, ["k"]), { k: "1.6" });
  assert.deepEqual(sourceNumbers({ k: { dollar: "", digits: 2 } }, { k: 2.9999 }, ["k"]), { k: "3.00" }, "rounding zeros stay");
});
