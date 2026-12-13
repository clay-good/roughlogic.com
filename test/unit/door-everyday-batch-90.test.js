import { test } from "node:test";
import assert from "node:assert/strict";
import { answerQuery } from "../../mcp/catalog.mjs";
import { queryFill } from "../../query-fill.js";

// Probing everyday trade questions at the agent door, 2026-12-12 (third batch).

// Each of these was NO_MATCH at the door while the website ranked the right
// tile first: "6 ft" missed the curated "6 foot opening", and nothing curated
// "btu needed to heat" or "how much gravel for a".
test("a header for a bare opening reaches header sizing with its span", async () => {
  for (const q of ["what size header for a 6 ft opening", "what size header for an 8 foot opening"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "header-sizing", q);
    assert.ok(Number(r.inputs.header_span_ft) > 0, q);
  }
});

test("btu needed to heat a house reaches the heating load, with the floor area", async () => {
  const r = await answerQuery({ query: "btu needed to heat a 1500 sq ft house" });
  assert.equal(r.id, "manual-j-heating");
  assert.equal(Number(r.inputs.floor_area_ft2), 1500);
});

// ...but a pool or a hot tub is not a house: the longer term keeps them on the
// pool heater (the website's first pick for both).
test("btu to heat a pool or hot tub stays on the pool heater", async () => {
  for (const q of ["how many btu to heat a pool", "btu needed to heat a hot tub"]) {
    assert.equal((await answerQuery({ query: q })).id, "pool-heater-btu", q);
  }
});

// Gravel for a driveway went to the mulch/topsoil volume; the gravel tile
// answers in tons as well as yards.
test("how much gravel for a driveway reaches the gravel tile", async () => {
  const r = await answerQuery({ query: "how much gravel for a 20x30 driveway 6 inches deep" });
  assert.equal(r.id, "aggregate");
  assert.equal(Number(r.inputs.area_ft2), 600);
  assert.equal(Number(r.inputs.depth_in), 6);
});

// "to R38" left the target R-value unread and asked for it. Read only where
// exactly one box asks for an R-value; two-box tiles keep asking.
test("R38 and R-38 fill the one R-value box", async () => {
  for (const [q, r38] of [["how much insulation for a 1000 sq ft attic to R38", 38], ["blown insulation to R-49 for 800 sq ft", 49]]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "blown-insulation-coverage", q);
    assert.equal(Number(r.inputs.target_r), r38, q);
  }
});

// "1/2 inch emt" is a conduit's trade size, not a length: it filled a 0.5 in
// stub height and the door ANSWERED "mark 0.5 in" for a take-up question.
// Where a take-up dropdown is keyed by size it picks it; elsewhere the size
// is dropped, and conduit fill still reads it as its trade size.
test("a conduit trade size picks the take-up and never becomes a length", async () => {
  const a = await answerQuery({ query: "1/2 inch emt 90 degree bend take up" });
  assert.equal(a.id, "conduit-90-stub");
  assert.equal(a.status, "MISSING_INPUTS");
  assert.equal(Number(a.inputs.deduct_in), 5);
  assert.equal(a.inputs.height_in, undefined);
  const b = await answerQuery({ query: "10 inch stub up on 3/4 emt" });
  assert.equal(Number(b.inputs.height_in), 10);
  assert.equal(Number(b.inputs.deduct_in), 6);
  const c = await answerQuery({ query: "how to bend a 1/2 inch emt offset" });
  assert.equal(c.id, "conduit-offset");
  assert.notEqual(c.status, "OK");
  const d = await answerQuery({ query: "how many wires in a 3/4 inch emt" });
  assert.equal(d.id, "conduit-fill");
  assert.equal(d.inputs.trade_size, "3/4");
});

// Over-specific aliases ("how many wires in a 1/2 emt", "how much does steel
// plate weigh") missed the everyday spellings.
test("conduit size, steel plate, air compressor and axle limit questions reach their tiles", async () => {
  for (const [q, id] of [
    ["what size conduit for 3 #6 wires", "conduit-fill"],
    ["how much does a 1 inch steel plate weigh per square foot", "metal-weight"],
    ["what size air compressor for a 1/2 impact", "air-compressor-cfm-sizing"],
    ["what is the gross weight limit for a 5 axle truck", "bridge-formula"],
  ]) assert.equal((await answerQuery({ query: q })).id, id, q);
});

// "a 4x8 sheet of 1/4 steel plate" filled 4 in THICK and 8 in wide (and the
// 1/4 as the length). A sheet size is feet; the fraction before "plate" is
// its thickness.
test("a 4x8 sheet of 1/4 plate is 48 by 96 inches, 1/4 inch thick", async () => {
  const r = await answerQuery({ query: "how much does a 4x8 sheet of 1/4 steel plate weigh" });
  assert.equal(r.id, "metal-weight");
  assert.equal(Number(r.inputs.width_in), 48);
  assert.equal(Number(r.inputs.length_in), 96);
  assert.equal(Number(r.inputs.thickness_in), 0.25);
});

// Contractor money questions (2026-12-12). "30 an hour" is the one wage/rate
// box; "i charge 150" the selling price; a "10000 job" its price -- a
// following noun had claimed the number as ten thousand jobs.
test("money words fill the wage, the price and the cost", async () => {
  const a = await answerQuery({ query: "what is my markup if i charge 150 and it costs 100" });
  assert.equal(a.id, "markup-vs-margin");
  assert.equal(a.status, "OK");
  assert.equal(Math.round(a.result.markup_pct), 50);
  const b = await answerQuery({ query: "what is the profit margin on a 10000 job with 7000 cost" });
  assert.equal(b.status, "OK");
  assert.equal(Math.round(b.result.margin_pct), 30);
  const c = await answerQuery({ query: "what is the labor burden on 25 an hour" });
  assert.equal(c.id, "labor-burden-rate");
  assert.equal(Number(c.inputs.wage), 25);
  const d = await answerQuery({ query: "how many sod pallets for 2000 sq ft" });
  assert.equal(Number(d.inputs.lawn_ft2), 2000);
  assert.equal(d.inputs.pallet_ft2, undefined);
});

// markup's value was Number(null) = 0: "the margin on a 10000 job that cost
// 7000" came back OK with a 0% margin. A blank value is refused.
test("a blank markup value is refused, not a 0% margin", async () => {
  const { run } = await import("../../mcp/catalog.mjs");
  const r = await run({ id: "markup", inputs: { cost: 100, mode: "margin_percent", value: null } });
  assert.ok(r.result.error);
  const q = await answerQuery({ query: "what is the margin on a 10000 job that cost 7000" });
  assert.notEqual(q.status, "OK");
});

test("drip edge and fence post concrete reach their tiles", async () => {
  assert.equal((await answerQuery({ query: "how much drip edge for a 30x40 house" })).id, "drip-edge-takeoff");
  assert.equal((await answerQuery({ query: "how many bags of concrete for a fence post" })).id, "post-hole-concrete");
});

// wsfu-demand read a blank (or 0) fixture-unit total as 0 and printed 3 gpm,
// extrapolated below the curve's first point. No fixtures has no demand.
test("a blank or zero WSFU total is refused, not 3 gpm", async () => {
  const { run } = await import("../../mcp/catalog.mjs");
  for (const wsfu of [null, 0]) {
    const r = await run({ id: "wsfu-demand", inputs: { wsfu, system_type: "flush_valve" } });
    assert.ok(r.result.error, String(wsfu));
  }
  assert.equal((await run({ id: "wsfu-demand", inputs: { wsfu: 120, system_type: "flush_valve" } })).result.gpm, 73);
});

// HVAC shorthand in a conversion: "btu" beside a power is btu per hour, and
// "tons" beside a power or a btu are tons of cooling. Both were NO_MATCH.
test("btu and tons convert the way HVAC says them", async () => {
  assert.equal((await answerQuery({ query: "how many btu is 3 tons" })).result.value, 36000);
  assert.equal((await answerQuery({ query: "how many btu in a ton" })).result.value, 12000);
  assert.equal(Math.round((await answerQuery({ query: "convert 1500 watts to btu" })).result.value), 5118);
  const { parseConversion } = await import("../../mcp/conversion-query.mjs");
  assert.equal(parseConversion("2 tons to pounds").category, "mass");
});

// Gauge readings: the pressure boxes carry no unit, so "120 psi suction
// pressure" filled nothing and "r410a" missed its option. And "subcooling"
// left the mode on superheat: "what is my subcooling" answered a NEGATIVE
// superheat.
test("superheat and subcooling read the gauge, the refrigerant and the mode", async () => {
  const sh = await answerQuery({ query: "what is the superheat if suction pressure is 120 psi and suction line temp is 55 on r410a" });
  assert.equal(sh.id, "superheat-subcool");
  assert.equal(sh.inputs.refrigerant, "R-410A");
  assert.equal(Math.round(sh.result.superheat_F), 14);
  const sc = await answerQuery({ query: "subcooling with 350 psi head pressure and 95 degree liquid line r410a" });
  assert.equal(sc.inputs.mode, "subcool");
  assert.equal(Math.round(sc.result.subcool_F), 13);
  const mine = await answerQuery({ query: "what is my subcooling at 300 psi and 90 degree liquid line on r22" });
  assert.equal(mine.inputs.mode, "subcool");
  assert.equal(mine.inputs.refrigerant, "R-22");
});

test("electrical burial depth, solar size and lumens reach their tiles; a gas line does not hit the NEC table", async () => {
  assert.equal((await answerQuery({ query: "how deep to bury pvc conduit under a driveway" })).id, "burial-depth-300-5");
  assert.notEqual((await answerQuery({ query: "how deep to bury a gas line" })).id, "burial-depth-300-5");
  const pv = await answerQuery({ query: "what size solar system for 1000 kwh a month" });
  assert.equal(pv.id, "pv-array-sizing");
  assert.equal(Number(pv.inputs.target_annual_kwh), 12000);
  assert.equal((await answerQuery({ query: "how many lumens for a 10x12 kitchen" })).id, "lumen-method");
});

// Solve-for wording (2026-12-12): a question names its unknown, and an
// unread one leaves the default mode computing something else.
test("solve-for questions pick their mode", async () => {
  // A truck's range was answered by hose-fill-time (filling a 30 gal tank).
  const range = await answerQuery({ query: "what is the range of a truck with a 30 gallon tank at 18 mpg" });
  assert.equal(range.id, "fuel-range");
  assert.equal(range.inputs.solve_for, "range");
  // "maximum loan" is maxloan, and the 10 percent debt yield its target.
  const dy = await answerQuery({ query: "what is the maximum loan for a 10 percent debt yield on 100000 noi" });
  assert.equal(dy.status, "OK");
  assert.equal(dy.inputs.mode, "maxloan");
  assert.equal(Number(dy.inputs.noi), 100000);
  // A valve's Cv is not its pressure drop, and "pressure drop across" solves for dp.
  const dp = await answerQuery({ query: "what is the pressure drop across a valve with cv 20 at 40 gpm" });
  assert.equal(dp.inputs.solve_for, "dp");
  assert.ok(dp.inputs.dp_psi == null); // left for the calculator to solve
  // "what size hole" solves for the diameter; "1/4 inch plate" is the thickness.
  const punch = await answerQuery({ query: "what size hole can a 60 ton punch make in 1/4 inch plate" });
  assert.equal(punch.inputs.solve_for, "diameter");
  assert.equal(Number(punch.inputs.thickness_in), 0.25);
  assert.ok(punch.inputs.diameter_in == null); // left for the calculator to solve
  assert.equal((await answerQuery({ query: "what temperature rise can a 199 kbtu tankless give at 5 gpm" })).inputs.solve_for, "dt");
  assert.equal((await answerQuery({ query: "what is the minimum radius for a 60 mph curve with 6 percent superelevation" })).inputs.mode, "rmin");
});

// A solve-for option word beside a number names that number (2026-12-12):
// "a 199 kbtu tankless" solved for kBTU and left the burner box blank;
// "flow through a valve with cv 20" read 20 as the flow.
test("a solve-for option word beside a number is that box's value", async () => {
  const flow = await answerQuery({ query: "what flow through a valve with cv 20 at 10 psi drop" });
  assert.equal(flow.status, "OK");
  assert.equal(flow.inputs.solve_for, "flow");
  assert.equal(Number(flow.inputs.cv), 20);
  assert.ok(Math.abs(flow.result.flow_gpm - 63.2456) < 0.01); // 20 x sqrt(10), blank SG = 1
  const dp = await answerQuery({ query: "what is the pressure drop across a valve with cv 20 at 40 gpm" });
  assert.equal(dp.status, "OK");
  assert.equal(dp.result.dp_psi, 4); // (40 / 20)^2
  const rise = await answerQuery({ query: "what temperature rise can a 199 kbtu tankless give at 5 gpm in chicago" });
  assert.equal(rise.status, "OK");
  assert.equal(rise.inputs.solve_for, "dt");
  assert.equal(Number(rise.inputs.kbtu_input), 199);
  assert.equal(rise.inputs.climate_zone, "5A_Chicago_IL");
});

test("a quadrant bearing and a bare azimuth convert", async () => {
  const az = await answerQuery({ query: "bearing S 30.5 E to azimuth" });
  assert.equal(az.status, "OK");
  assert.equal(az.result.azimuth_deg, 149.5);
  const sw = await answerQuery({ query: "what is the azimuth of s 30 w" });
  assert.equal(sw.result.azimuth_deg, 210);
  const br = await answerQuery({ query: "convert azimuth 225 to bearing" });
  assert.equal(br.status, "OK");
  assert.equal(br.result.quadrant, "SW");
  assert.equal(br.result.quadrant_angle_deg, 45);
});

// Trade words for a dropdown choice the option value does not spell
// (2026-12-12): each answered OK on the DEFAULT choice before.
test("trade words select their dropdown choice", async () => {
  const gen = await answerQuery({ query: "generator conductor size for a single phase 100 amp generator" });
  assert.equal(String(gen.inputs.phase), "1");
  const lrk = await answerQuery({ query: "locked rotor kva for a single phase 5 hp motor code g" });
  assert.equal(String(lrk.inputs.phase), "1");
  const duct = await answerQuery({ query: "duct size for 800 cfm in duct board" });
  assert.equal(duct.inputs.material, "fiberboard");
  const dc = await answerQuery({ query: "backflow size for a 2 inch double check assembly" });
  assert.equal(dc.inputs.assembly_type, "DC");
  const rp = await answerQuery({ query: "rpz backflow size for 1 inch high hazard" });
  assert.equal(rp.inputs.assembly_type, "RP");
  // A Type II hood is a kitchen hood, and a 10 ft hood is 10 ft long -- not 10 by 10.
  const hood = await answerQuery({ query: "type ii hood exhaust cfm for a 10 ft hood" });
  assert.equal(hood.id, "hood-exhaust");
  assert.equal(hood.inputs.hood_class, "II");
  assert.equal(Number(hood.inputs.length_ft), 10);
  assert.ok(hood.inputs.width_ft == null);
  // The article "a" is not soil type A.
  const shore = await answerQuery({ query: "timber shoring for a 10 ft deep trench in type c soil" });
  assert.equal(shore.id, "osha-timber-trench-shoring");
  assert.equal(shore.inputs.soil_type, "C");
});

// "load calc" is Manual J at the door; an electrical service load calc
// named as one reached the cooling load (2026-12-12).
test("an electrical load calc reaches the service-load calculators", async () => {
  for (const [q, id] of [
    ["200 amp service load calc for a 2000 sq ft house", "service-load"],
    ["dwelling unit load calculation 2000 sq ft", "service-load"],
    ["standard method load calc 1800 sq ft", "service-load-standard"],
    ["can i add a heat pump to my 100 amp service", "existing-load-220-87"],
    ["manual j load calc for a 2000 sq ft house", "manual-j-cooling"],
    ["cooling load calc 1500 sq ft", "manual-j-cooling"],
  ]) assert.equal((await answerQuery({ query: q })).id, id, q);
});

// Rafters and gas lines (2026-12-12): "how many 2x6 rafters" reached the
// REBAR tile, and "what size gas line for" matched nothing.
test("rafter counts and gas lines reach their calculators and read their lengths", async () => {
  const raf = await answerQuery({ query: "how many rafters for a 30 ft long roof at 24 inches on center" });
  assert.equal(raf.id, "joist-count");
  assert.equal(raf.result.joists, 16); // 30 ft / 2 ft = 15 spaces + 1
  assert.equal((await answerQuery({ query: "how many 2x6 rafters for a 24 ft wide garage roof 16 inches on center" })).id, "joist-count");
  const deck = await answerQuery({ query: "how many joists for a 20 ft long deck 12 ft long joists 16 inches on center" });
  assert.equal(Number(deck.inputs.run_ft), 20);
  assert.equal(Number(deck.inputs.span_ft), 12);
  const gas = await answerQuery({ query: "what size gas line for 200000 btu natural gas 50 ft run" });
  assert.equal(gas.id, "gas-pipe-sizing");
  assert.equal(Number(gas.inputs.length_ft), 50);
  assert.equal(gas.result.recommended_size, "1"); // IFGC 402.4(2): 1 in carries 284 cfh at 50 ft
});

// spec-v2060: "what slope for a 4 inch sewer pipe" answered nothing.
test("a drain pipe size answers its IPC 704.1 minimum slope", async () => {
  const four = await answerQuery({ query: "what slope for a 4 inch sewer pipe" });
  assert.equal(four.status, "OK");
  assert.equal(four.result.min_in_per_ft, 0.125);
  assert.equal((await answerQuery({ query: "minimum slope for a 2 inch drain" })).result.min_in_per_ft, 0.25);
  assert.equal((await answerQuery({ query: "what slope for an 8 inch sewer line" })).result.min_in_per_ft, 0.0625);
  const check = await answerQuery({ query: "is 1/8 inch per foot enough for a 2 inch drain" });
  assert.equal(check.status, "OK");
  assert.equal(check.result.meets_minimum, false);
});

test("a drain's run gives its total fall", async () => {
  const r = await answerQuery({ query: "how much fall for a 3 inch drain over 40 feet" });
  assert.equal(r.status, "OK");
  assert.equal(r.result.min_fall_in, 5); // 1/8 in/ft x 40 ft
  const s = await answerQuery({ query: "1/4 inch per foot over 60 ft for a 4 inch sewer" });
  assert.equal(s.result.fall_in, 15);
  assert.equal(s.result.meets_minimum, true);
});

// A fractional horsepower, rebar by its diameter, and bagged concrete by
// brand name (2026-12-12): each read nothing or matched nothing before.
test("fractional hp, rebar diameters and bagged-concrete brands are read", async () => {
  const motor = await answerQuery({ query: "how many amps does a 1/2 hp motor draw at 115 volts single phase" });
  assert.equal(motor.status, "OK");
  assert.equal(motor.result.fla_A, 9.8); // NEC Table 430.248
  const bar = await answerQuery({ query: "how much does 100 ft of 1/2 inch rebar weigh" });
  assert.equal(bar.inputs.bar_size, "4");
  assert.ok(Math.abs(bar.result.weight_lb - 66.8) < 1e-9); // #4 = 0.668 lb/ft
  const bags = await answerQuery({ query: "how many bags of quikrete for a 4 by 4 pad 4 inches thick" });
  assert.equal(bags.id, "concrete-premix-bags");
  assert.equal(bags.status, "OK");
});

// spec-v2061: every NEC 430.248/430.250 size, and a 480 V system on the 460 V column.
test("motor FLC answers every NEC table size and a system voltage", async () => {
  for (const [q, a] of [
    ["3/4 hp motor amps at 230 volts single phase", 6.9],
    ["1/3 hp motor amps at 115 volts single phase", 7.2],
    ["15 hp motor amps at 460 volts three phase", 21],
    ["100 hp motor fla at 480 volts three phase", 124],
    ["1 hp motor at 120v single phase", 16],
  ]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.status, "OK", q);
    assert.equal(r.result.fla_A, a, q);
  }
});

// 2026-12-12 sweep: a wall by its length and height, a markup job, and
// gutters / underlayment / the 120% rule by their everyday names.
test("a wall's length and height, a markup job and roofing names are read", async () => {
  const wall = await answerQuery({ query: "how many concrete blocks for a 40 ft long 4 ft high wall" });
  assert.equal(Number(wall.inputs.wall_area_ft2), 160);
  assert.ok(wall.inputs.mortar_joint_in == null || Number(wall.inputs.mortar_joint_in) < 1); // never the 480 in it once read
  const job = await answerQuery({ query: "what should i charge for a 5000 dollar job with 20 percent margin" });
  assert.equal(job.status, "OK");
  assert.equal(job.result.selling_price, 6250); // 5000 / (1 - 0.20)
  assert.equal((await answerQuery({ query: "what size gutter for a 2000 sq ft roof" })).id, "gutter-downspout");
  assert.equal((await answerQuery({ query: "how much underlayment for 500 sq ft" })).id, "roof-underlayment-rolls");
  assert.equal((await answerQuery({ query: "what size solar breaker for a 200 amp panel with a 200 amp bus" })).id, "pv-interconnection-busbar");
  assert.notEqual((await answerQuery({ query: "what size breaker for a 30 amp panel with a 100 amp main" })).id, "pv-interconnection-busbar");
});

// spec-v2062: "what size joist for a 14 ft span" read nothing.
test("a required span finds the smallest joist", async () => {
  const r = await answerQuery({ query: "what size joist for a 14 ft span at 50 psf douglas fir" });
  assert.equal(r.status, "OK");
  assert.equal(r.inputs.species_grade, "DF-L_No2");
  assert.equal(r.result.smallest_size, "2x10");
  assert.equal((await answerQuery({ query: "what size #1 douglas fir joist for 17 ft at 50 psf" })).inputs.species_grade, "DF-L_No1");
  // A size the reader names is the member asked about, not a search.
  const named = await answerQuery({ query: "how much weight can a 2x10 joist hold at 12 foot span" });
  assert.equal(named.inputs.nominal_size, "2x10");
  assert.ok(named.inputs.required_span_ft == null);
});

// spec-v2063: a fixture-unit total sizes the pipe.
test("a fixture-unit total sizes the supply and the drain", async () => {
  const w = await answerQuery({ query: "what size water line for 20 fixture units 100 ft" });
  assert.equal(w.id, "wsfu-demand");
  assert.equal(w.result.recommended_supply_size, "1");
  const d = await answerQuery({ query: "what size drain for 40 fixture units" });
  assert.equal(d.id, "sanitary-dfu");
  assert.equal(Number(d.inputs.dfu_total), 40);
  assert.ok(d.inputs.branch_intervals == null); // never the stack intervals, as once read
  const s = await answerQuery({ query: "sewer size for 200 dfu at 1/8 inch per foot" });
  assert.equal(s.inputs.config, "building_drain");
  assert.equal(Number(s.inputs.slope_in_per_ft), 0.125);
  assert.equal(s.result.min_size_in, 5);
});

// A question that ASKS for the fixture units has none in it to read.
test("how many fixture units is asked, not read from a room count", async () => {
  const r = await answerQuery({ query: "how many fixture units for a 3 bathroom house" });
  assert.notEqual(r.status, "OK");
  assert.ok(!r.inputs || r.inputs.wsfu == null);
});

// spec-v2064: "how far apart should deck posts be" lists the spacing per beam.
test("deck post spacing is answered per beam", async () => {
  const r = await answerQuery({ query: "how far apart should deck posts be with 12 ft joists" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "deck-beam-post");
  assert.equal(r.result.post_spacing_options.length, 6);
  const s = await answerQuery({ query: "what size beam for a 12 ft deep deck with posts 8 ft apart" });
  assert.equal(s.result.beam_label, "(2) 2x10 SYP No2");
});

// spec-v2065: break-even from overhead and margin.
test("break-even on overhead at a margin answers revenue", async () => {
  const r = await answerQuery({ query: "what is the break even on a 50000 overhead with 30 percent margin" });
  assert.equal(r.status, "OK");
  assert.equal(r.id, "breakeven");
  assert.ok(Math.abs(r.result.breakeven_revenue - 166666.67) < 0.01);
  const y = await answerQuery({ query: "how much do i need to sell to break even with 120,000 a year overhead at a 25% margin" });
  assert.equal(y.result.breakeven_revenue, 480000);
});

// The production rate is the estimate: asked, never a placeholder 25.
test("labor hours ask for the production rate and read a crew", async () => {
  const a = await answerQuery({ query: "how many hours to frame a 2000 sq ft house" });
  assert.equal(a.id, "labor-hours-estimate");
  assert.notEqual(a.status, "OK");
  assert.equal(Number(a.inputs.quantity), 2000);
  assert.ok(a.missing.some((m) => m.key === "units_per_worker_hour"));
  const b = await answerQuery({ query: "labor hours for 2000 sq ft at 40 sq ft per worker hour with a 4 man crew" });
  assert.equal(b.inputs.crew_size, 4);
  assert.ok(Math.abs(b.result.worker_hours - 2000 / (40 * 0.85)) < 1e-9);
});

// 2026-12-12 sweep: concrete tubes and pads, checkbox words, a wall run.
test("tubes, pads, primer, continuous loads and a flood-cut wall run are read", async () => {
  const tube = await answerQuery({ query: "how many sonotubes of concrete for 8 inch tubes 4 ft deep" });
  assert.equal(tube.inputs.shape, "column");
  assert.deepEqual([tube.inputs.diameter_in, tube.inputs.height_ft], [8, 4]);
  assert.ok(tube.inputs.thickness_in == null); // once read as 48 in of slab
  const pad = await answerQuery({ query: "how many bags of concrete for a 4 ft by 4 ft by 4 inch pad" });
  assert.deepEqual([pad.inputs.length_ft, pad.inputs.width_ft, pad.inputs.thickness_in], [4, 4, 4]);
  const primer = await answerQuery({ query: "how much primer for 400 sq ft" });
  assert.equal(primer.id, "paint-coverage");
  assert.ok(primer.result.primer_gallons > 0); // once 0 with the box left off
  assert.equal((await answerQuery({ query: "paint for 400 sq ft without primer" })).result.primer_gallons, 0);
  assert.equal((await answerQuery({ query: "breaker size for a 30 amp continuous load" })).result.next_standard_A, 40);
  const fc = await answerQuery({ query: "flood cut for 40 ft of wall with insulation" });
  assert.equal(fc.inputs.wall_run_lf, 40);
  assert.ok(fc.inputs.cut_height_in == null || Number(fc.inputs.cut_height_in) !== 480);
});

// spec-v2066: conduit size from a wire count.
test("conduit size from a count of one wire size", async () => {
  const a = await answerQuery({ query: "what size emt for 3 #6 thhn" });
  assert.equal(a.status, "OK");
  assert.deepEqual([a.inputs.awg, a.inputs.count, a.result.smallest_trade_size], ["6", 3, "3/4"]);
  const b = await answerQuery({ query: "can i fit 6 #8 thhn in 3/4 emt" });
  assert.equal(b.inputs.awg, "8");
  assert.equal(b.result.pass, true);
  const c = await answerQuery({ query: "what size pvc conduit for 4 4/0 thhn" });
  assert.deepEqual([c.inputs.conduit, c.inputs.awg, c.result.smallest_trade_size], ["PVC_40", "4/0", "2"]);
  assert.notEqual((await answerQuery({ query: "what size schedule 80 pvc for 3 #6 thhn" })).status, "OK");
});

// spec-v2067: an AC's running amps; a plain SEER read as SEER2.
test("an AC's running amps, with SEER read as SEER2", async () => {
  const a = await answerQuery({ query: "how many amps does a 3 ton ac draw" });
  assert.equal(a.id, "ac-energy-use");
  assert.ok(Math.abs(a.result.running_amps - 11.19) < 0.01);
  assert.ok(a.defaulted.includes("voltage_v"));
  const b = await answerQuery({ query: "how many amps does a 3 ton ac draw at 208 volts with a 16 seer" });
  assert.deepEqual([b.inputs.seer2, b.inputs.voltage_v], [15.2, 208]);
  assert.equal((await answerQuery({ query: "3 ton ac at 15.2 seer2 energy use" })).inputs.seer2, 15.2);
});

// 2026-12-13: a dropdown by its everyday word, and MPG read as a unit.
test("fuel range keeps the tank and the mpg apart and asks the range", async () => {
  for (const q of ["how far can i go on a 30 gallon tank at 15 mpg", "diesel truck 30 gallon tank 15 mpg range", "15 mpg 30 gallon tank how far"]) {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, "fuel-range", q);
    assert.deepEqual([r.inputs.tank_gal, r.inputs.mpg, r.inputs.solve_for], [30, 15, "range"], q);
  }
  const lpg = await answerQuery({ query: "how far can i go on a 20 gallon tank of lpg at 18 mpg" });
  assert.equal(lpg.inputs.fuel, "LPG");
  const t = await answerQuery({ query: "what size tank for 400 mile range at 25 mpg" });
  assert.equal(t.inputs.solve_for, "tank");
});

test("a dropdown by the word people use for it", async () => {
  const pick = async (q) => (await answerQuery({ query: q })).inputs;
  assert.equal((await pick("lighting power density for a school 20000 sq ft")).occupancy_class, "classroom");
  assert.equal((await pick("lighting power density manufacturing facility 50000 sq ft")).occupancy_class, "industrial");
  assert.equal((await pick("plywood span for subfloor 3/4 inch 16 inch spacing")).application, "floor");
  assert.equal((await pick("drywall for walls only 12x14 room 8 ft ceiling")).room_ceiling, "exclude");
  assert.equal((await pick("drywall 12x14 room 8 ft walls and ceiling")).room_ceiling, undefined);
});

// 2026-12-13: a count's noun at the end names its number, so the question
// reads value-then-name throughout.
test("a spring's wire and mean diameter stay apart before a coil count", async () => {
  const r = await answerQuery({ query: "spring rate 0.08 in wire 0.6 in mean diameter 10 active coils music wire" });
  assert.equal(r.id, "helical-spring-rate");
  assert.deepEqual([r.inputs.wire_diameter_in, r.inputs.mean_coil_diameter_in, r.inputs.active_coils], [0.08, 0.6, 10]);
});

// 2026-12-13: the one box with a word of its own written takes the number.
test("mean diameter names the mean coil diameter, not the wire", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readdirSync, readFileSync } = await import("node:fs");
  const dir = new URL("../../data/fields/", import.meta.url);
  const T = {};
  for (const f of readdirSync(dir)) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL(f, dir), "utf8")).tiles);
  assert.deepEqual(queryFill("wire 0.08 in, mean diameter 0.6 in", T["helical-spring-rate"]).filled, { wire_diameter_in: "0.08", mean_coil_diameter_in: "0.6" });
  assert.deepEqual(queryFill("diameter 0.6 in", T["helical-spring-rate"]).filled, {});
});

// spec-v2068: a room's supply airflow from its sensible load.
test("room cfm comes from the room's load, not a water flow", async () => {
  const r = await answerQuery({ query: "room cfm 6000 btu heat gain 20 degree delta t" });
  assert.equal(r.id, "room-supply-cfm");
  assert.ok(Math.abs(r.result.cfm - 277.78) < 0.01);
  const a = await answerQuery({ query: "how many cfm does a room need" });
  assert.equal(a.id, "room-supply-cfm");
  assert.notEqual(a.status, "OK"); // the load is asked for, never assumed
});

// 2026-12-13: markup from a margin, and a solar system from a monthly use.
test("markup for a margin, and solar panels for a monthly use", async () => {
  const mk = await answerQuery({ query: "what is the markup to get a 30 percent margin" });
  assert.equal(mk.id, "markup-vs-margin");
  assert.ok(Math.abs(mk.result.markup_pct - 300 / 7) < 1e-9); // 42.86%
  const pv = await answerQuery({ query: "what size solar system for 1200 kwh per month at 4.5 sun hours" });
  assert.equal(pv.id, "pv-array-sizing");
  assert.deepEqual([pv.inputs.target_annual_kwh, pv.inputs.psh], [14400, 4.5]);
  assert.equal((await answerQuery({ query: "how many solar panels to make 900 kwh a month" })).inputs.target_annual_kwh, 10800);
});

// 2026-12-13: four everyday numbers that went to the wrong box or nowhere.
test("hours worked, a nitrogen rate, a fuel price and a loan term land in their own boxes", async () => {
  const ot = await answerQuery({ query: "how much overtime pay for 50 hours at 25 an hour" });
  assert.deepEqual([ot.inputs.total_hours, ot.inputs.double_time_threshold_hr], [50, undefined]);
  const dt = await answerQuery({ query: "overtime pay 70 hours at 30 an hour, double time over 60 hours" });
  assert.deepEqual([dt.inputs.total_hours, dt.inputs.double_time_threshold_hr], [70, 60]);
  const n = await answerQuery({ query: "how much fertilizer for 5000 sq ft lawn at 1 lb nitrogen per 1000" });
  assert.equal(n.inputs.n_lb_per_1000, "1");
  assert.equal(n.inputs.n_pct, undefined);
  assert.equal((await answerQuery({ query: "how much does it cost to drive 300 miles at 25 mpg and 3.50 a gallon" })).inputs.fuel_price_per_gallon, 3.5);
  assert.equal((await answerQuery({ query: "how much is a 250000 loan at 7 percent for 30 years per month" })).inputs.term_months, 360);
});

// 2026-12-13: threads by size and pitch, gas cylinders, and a profit.
test("a thread by its size-pitch, a cylinder's runtime, and a profit", async () => {
  const t = await answerQuery({ query: "what size drill for a 3/8-16 tap" });
  assert.deepEqual([t.id, t.inputs.major_dia_in, t.inputs.tpi], ["tap-drill-size", 0.375, 16]);
  assert.equal((await answerQuery({ query: "tap drill for #10-24" })).inputs.major_dia_in, 0.19);
  assert.equal((await answerQuery({ query: "what torque for a 1/2-13 grade 8 bolt" })).inputs.diameter_in, "0.5");
  const g = await answerQuery({ query: "how long will a 80 cubic foot argon tank last at 25 cfh" });
  assert.equal(g.id, "shielding-gas-runtime");
  assert.equal(g.result.runtime_hr_per_cyl, 3.2);
  const p = await answerQuery({ query: "what is my profit if i sell for 5000 and it costs 3800" });
  assert.deepEqual([p.id, p.result.profit_per_unit], ["markup-vs-margin", 1200]);
  assert.deepEqual((await answerQuery({ query: "markup vs margin price 5000 cost 3800" })).inputs, { cost: 3800, price: 5000 });
});

// spec-v2069: how many conductors fit in a box.
test("how many wires fit in a standard box", async () => {
  const a = await answerQuery({ query: "how many 12 gauge wires in a 4 x 1-1/2 square box" });
  assert.deepEqual([a.status, a.id, a.result.max_conductors], ["OK", "box-fill", 9]);
  assert.equal((await answerQuery({ query: "how many #14 wires fit in a 4x2-1/8 square box" })).result.max_conductors, 15);
  assert.equal((await answerQuery({ query: "how many 12 gauge wires in a 4 x 1-1/2 square box with a receptacle and clamps" })).result.max_conductors, 6);
  const f = await answerQuery({ query: "box fill 6 12 gauge wires 4 x 1-1/2 square box 1 device" });
  assert.deepEqual([f.result.fill_in3, f.result.pass], [18, true]);
});

// spec-v2070: fuel per hour from a BTU rating; siding by its wall area.
test("fuel burn rate questions and siding by the wall", async () => {
  const p = await answerQuery({ query: "propane gallons per hour for 100000 btu" });
  assert.deepEqual([p.status, p.id], ["OK", "fuel-burn-rate"]);
  assert.ok(Math.abs(p.result.fuel_per_hr - 100000 / 91500) < 1e-9);
  const c = await answerQuery({ query: "how long will a 20 lb propane tank last on a 40000 btu burner" });
  assert.ok(Math.abs(c.result.hours_on_tank - 10.8156) < 1e-3);
  assert.equal((await answerQuery({ query: "how many gallons of propane in a 500 gallon tank at 60 percent" })).result.fuel_in_tank, 300);
  const o = await answerQuery({ query: "gallons of oil per hour for a 140000 btu furnace" });
  assert.equal(o.inputs.fuel, "heating_oil");
  assert.equal((await answerQuery({ query: "how much natural gas does a 100000 btu furnace use per hour" })).inputs.fuel, "natural_gas");
  assert.equal((await answerQuery({ query: "cost per hour to run a 60000 btu propane heater at $3 a gallon" })).inputs.price_per_unit, 3);
  const s = await answerQuery({ query: "how many squares of siding for 2000 sq ft of walls with 200 sq ft of windows" });
  assert.deepEqual([s.id, s.inputs.wall_area_sf, s.inputs.opening_area_sf], ["siding-takeoff", 2000, 200]);
  assert.notEqual((await answerQuery({ query: "how many bundles of siding for a 1500 sq ft house" })).status, "OK");
});

// 2026-12-13: tons of AC, stairs by height, stucco by area.
test("a 2 ton ac in btu, a stair's rise by its height, stucco by the area", async () => {
  assert.equal((await answerQuery({ query: "how many btu is a 2 ton ac" })).result.value, 24000);
  assert.equal((await answerQuery({ query: "how many tons is a 36000 btu unit" })).result.value, 3);
  assert.equal((await answerQuery({ query: "convert 2 tons to pounds" })).inputs.from, "ton_short");
  const s = await answerQuery({ query: "how many stairs for a deck 30 inches high" });
  assert.deepEqual([s.id, s.inputs.total_rise_in, s.inputs.preferred_riser_height_in], ["stairs", 30, undefined]);
  assert.equal((await answerQuery({ query: "how many steps for a 9 foot floor to floor height" })).inputs.total_rise_in, 108);
  assert.notEqual((await answerQuery({ query: "how many stairs for a 9 ft ceiling" })).status, "OK");
  assert.equal((await answerQuery({ query: "how much stucco for 1000 sq ft" })).result.bags, 96);
});

test("a shared label word reads the word after it", () => {
  const rows = [{ d: "total_rise_in", l: "Total rise", u: "in", k: "number" }, { d: "total_run_in", l: "Total run", u: "in", k: "number" }];
  assert.deepEqual(queryFill("108 inch total rise 140 inch total run", rows).filled, { total_rise_in: "108", total_run_in: "140" });
});

// 2026-12-13: concrete by the count, a 120 V motor, sheets and post holes.
test("ten sonotubes, a 120 v motor, plywood sheets and post-hole bags", async () => {
  const c = await answerQuery({ query: "how much concrete for 10 sonotubes 12 inch 4 ft deep" });
  assert.deepEqual([c.inputs.count, +c.result.cubic_yards.toFixed(3)], [10, 1.164]);
  const m = await answerQuery({ query: "how many amps does a 1 hp motor draw at 120 volts" });
  assert.deepEqual([m.inputs.phase, m.result.fla_A], ["single", 16]);
  assert.equal((await answerQuery({ query: "how many amps does a 5 hp motor draw at 208 volts 3 phase" })).inputs.phase, "three");
  assert.equal((await answerQuery({ query: "how many sheets of plywood for a 10x12 shed floor" })).result.sheets, 5);
  assert.equal((await answerQuery({ query: "concrete for 4 post holes 10 inch 3 ft deep" })).status, "OK");
});

// 2026-12-13: a salary by the year, trusses at 24 in, a joist's spacing.
test("a salary a year, trusses at 24 in, and a joist span's on-center spacing", async () => {
  const s = await answerQuery({ query: "what is 80000 a year hourly" });
  assert.deepEqual([s.id, s.inputs.annual_salary], ["hourly-to-salary", 80000]);
  assert.ok(Math.abs(s.result.hourly - 80000 / 2080) < 1e-9);
  assert.equal((await answerQuery({ query: "$80k a year is how much an hour" })).inputs.annual_salary, 80000);
  const t = await answerQuery({ query: "how many trusses for a 30 ft long garage" });
  assert.deepEqual([t.id, t.inputs.spacing_in, t.result.joists], ["joist-count", 24, 16]);
  assert.equal((await answerQuery({ query: "how many trusses for a 30 ft long garage at 16 inch spacing" })).inputs.spacing_in, 16);
  assert.equal((await answerQuery({ query: "how many joists for a 16x20 floor" })).inputs.spacing_in, undefined);
  const g = await answerQuery({ query: "how many trusses for a 24x36 garage" });
  assert.deepEqual([g.inputs.run_ft, g.inputs.span_ft, g.result.joists], [36, 24, 19]);
  const j = await answerQuery({ query: "how far can a 2x8 joist span at 16 inches on center" });
  assert.deepEqual([j.id, j.inputs.tributary_width_in, j.inputs.nominal_size], ["lumber-spans", "16", "2x8"]);
});

// 2026-12-13 fifth sweep: copper by default, occupants, beds each, cubic yards.
test("voltage drop on copper, septic occupants, beds each, yards and ounces", async () => {
  const v = await answerQuery({ query: "whats the voltage drop on 12 awg 100 ft at 15 amps 120v" });
  assert.deepEqual([v.status, v.id], ["OK", "voltage-drop"]);
  assert.equal((await answerQuery({ query: "voltage drop 6 awg aluminum 200 ft 50 amps 240v" })).inputs.material, "aluminum");
  assert.equal((await answerQuery({ query: "we have a 1500 gallon septic how often to pump with 4 people" })).inputs.people, 4);
  assert.equal((await answerQuery({ query: "how much mulch do i need for 3 beds that are 10x4 each 3 inches deep" })).inputs.area_ft2, 120);
  assert.equal((await answerQuery({ query: "my driveway is 50 feet long and 12 feet wide how much gravel 4 inches deep" })).inputs.area_ft2, 600);
  assert.equal((await answerQuery({ query: "cubic feet in a 40 yard dumpster" })).result.value, 1080);
  assert.equal((await answerQuery({ query: "how many cubic feet in a yard of mulch" })).result.value, 27);
  assert.equal((await answerQuery({ query: "how many ounces in 2 liters" })).inputs.to, "fl_oz_us");
  assert.equal((await answerQuery({ query: "how many ounces in a pound" })).result.value, 16);
  assert.ok(Math.abs((await answerQuery({ query: "what is the head pressure of 50 feet of water" })).result.value - 21.6547) < 1e-3);
});

// 2026-12-13 sixth sweep: pipe by schedule, steel by default, engines, belts.
test("pipe weight by schedule, plate in steel, displacement alone, belt length", async () => {
  const p = await answerQuery({ query: "how much does 10 feet of 2 inch schedule 40 pipe weigh" });
  assert.deepEqual([p.status, p.id, p.inputs.shape, p.inputs.dia_in, p.inputs.id_in], ["OK", "metal-weight", "round-tube", 2.375, 2.067]);
  assert.ok(Math.abs(p.result.weight_per_piece_lb - 36.57) < 0.05); // ASME B36.10: 3.65 lb/ft
  assert.equal((await answerQuery({ query: "weight of 20 ft of 4 inch sch 80 steel pipe" })).inputs.id_in, 3.826);
  assert.ok(Math.abs((await answerQuery({ query: "how much does a 4x8 sheet of 1/4 steel plate weigh" })).result.weight_per_piece_lb - 326.7) < 0.1);
  assert.equal((await answerQuery({ query: "weight of a 1 inch aluminum round bar 12 ft long" })).inputs.density_lb_in3, 0.098);
  const e = await answerQuery({ query: "cubic inches of a v8 with a bore of 4 and stroke of 3.48" });
  assert.deepEqual([e.status, e.inputs.cylinders, e.inputs.bore_in, e.inputs.stroke_in, e.result.compression_ratio], ["OK", 8, 4, 3.48, null]);
  assert.ok(Math.abs(e.result.displacement_in3 - 349.85) < 0.01);
  // A ratio needs the gasket and deck: still asked, never assumed zero.
  assert.equal((await answerQuery({ query: "compression ratio 4 bore 3.48 stroke 8 cylinders 64 cc chamber" })).status, "MISSING_INPUTS");
  const b = await answerQuery({ query: "what belt length for 6 inch and 3 inch pulleys 20 inches apart" });
  assert.deepEqual([b.status, b.id, b.inputs.center_distance_in], ["OK", "belt-pulley", 20]);
  assert.ok(Math.abs(b.result.belt_length_in - 54.25) < 0.01);
});

// 2026-12-13 seventh sweep: a lone "sq ft" is never cubic feet; roofing squares.
test("a floor area never fills a volume box; squares of roof", async () => {
  const d = await answerQuery({ query: "what size dehumidifier for a 1000 sq ft basement" });
  assert.notEqual(d.status, "OK"); // it read 1000 sq ft as 1000 cubic feet
  assert.equal((await answerQuery({ query: "dehumidifier for 1000 cubic feet" })).inputs.room_cubic_feet, 1000);
  assert.equal((await answerQuery({ query: "decimal to fraction 0.6875" })).inputs.value_in, 0.6875);
  const r = await answerQuery({ query: "how many bundles of shingles for a 30 square roof" });
  assert.deepEqual([r.status, r.id, r.inputs.roof_area_ft2], ["OK", "roofing-squares", 3000]);
  const p = await answerQuery({ query: "how many squares is a 40x30 roof with 6/12 pitch" });
  assert.deepEqual([p.status, p.inputs.footprint_ft2, p.inputs.pitch_rise], ["OK", 1200, 6]);
  assert.equal((await answerQuery({ query: "what size furnace for 2000 sq ft" })).id, "manual-j-heating");
});

// 2026-12-13 eighth sweep: an hourly rate is never a salary, and back.
test("hourly to salary reads each side once", async () => {
  const cases = [
    ["what is 18 dollars an hour per year", "hourly_rate", 18],
    ["$25 an hour salary", "hourly_rate", 25],
    ["how much is 22.50 an hour yearly", "hourly_rate", 22.5],
    ["18 an hour is how much a year", "hourly_rate", 18],
    ["what is my hourly rate if i want to make 100000 a year", "annual_salary", 100000],
    ["hourly rate for a 60000 salary", "annual_salary", 60000],
    ["80k salary to hourly", "annual_salary", 80000],
  ];
  for (const [q, key, v] of cases) {
    const r = await answerQuery({ query: q });
    assert.deepEqual([r.status, r.id, Object.keys(r.inputs), r.inputs[key]], ["OK", "hourly-to-salary", [key], v], q);
  }
});

// 2026-12-13 ninth sweep: kVA has a unit, a voltage before "phase", box sizing.
test("kVA at a stated voltage, and the box for some wires and a switch", async () => {
  const a = await answerQuery({ query: "amps for 5000 watts at 208 single phase" });
  assert.equal(a.inputs.volts, 208); // answered at the 240 V default before
  assert.ok(Math.abs(a.result.amps - 24.04) < 0.01);
  const k = await answerQuery({ query: "amps for 75 kva at 480 3 phase" });
  assert.deepEqual([k.inputs.kva, k.inputs.volts, k.inputs.phase], [75, 480, "three"]);
  assert.ok(Math.abs(k.result.amps - 90.21) < 0.01);
  const b = await answerQuery({ query: "what size box for 4 12 gauge wires and 1 switch" });
  assert.deepEqual([b.status, b.id, b.inputs.devices, b.result.fill_in3], ["OK", "box-fill", 1, 13.5]);
  // A box the question names is asked for, never sized around.
  assert.equal((await answerQuery({ query: "box fill for a 4x4 box with 6 #12 wires" })).status, "MISSING_INPUTS");
});

// 2026-12-13 unread-and-defaulted sweep: a grout joint without "inch".
test("a joint without its unit is the joint, in inches", async () => {
  const a = await answerQuery({ query: "how much grout for 100 sq ft of 12x24 tile with 1/8 joint" });
  const b = await answerQuery({ query: "how much grout for 100 sq ft of 12x24 tile with 3/16 joints" });
  assert.deepEqual([a.inputs.grout_joint_width_in, b.inputs.grout_joint_width_in], [0.125, 0.1875]);
  assert.ok(Math.abs(b.result.grout_lb / a.result.grout_lb - 1.5) < 1e-9); // was the same at the default joint
  assert.equal((await answerQuery({ query: "how many bricks for a 10x8 wall with 3/8 mortar joint" })).inputs.mortar_joint_in, "0.375");
});

// 2026-12-13 tenth sweep: a count of something else, livestock, material weight.
test("10 cows is not 10 bales, and hay is reckoned by the head", async () => {
  const h = await answerQuery({ query: "how many bales of hay for 10 cows for the winter" });
  assert.deepEqual([h.status, h.id, h.inputs.head, h.inputs.bales], ["OK", "hay-needed", 10, undefined]);
  const d = await answerQuery({ query: "how much hay for 40 head of cattle for 120 days 1200 lb cows 1000 lb bales" });
  assert.deepEqual([d.inputs.head, d.inputs.days, d.inputs.body_weight_lb, d.inputs.bale_weight_lb], [40, 120, 1200, 1000]);
  // Manure is not gravel: its weight asks for a bulk density.
  const m = await answerQuery({ query: "how much does a cubic yard of manure weigh" });
  assert.deepEqual([m.status, m.id], ["MISSING_INPUTS", "mulch-topsoil-volume"]);
});

// 2026-12-13 partial misreads: a value that would survive the follow-up.
test("no stray value is kept for the follow-up question", async () => {
  const r = await answerQuery({ query: "how many square feet of metal roofing for a 30x40 building" });
  assert.equal(r.inputs?.fasteners_per_sq, undefined); // "square" took the 30
  const w = await answerQuery({ query: "how many rods to weld 100 feet of fillet" });
  assert.equal(w.inputs?.fillet_leg_in, undefined); // 100 ft became a 1,200 in leg
  const t = await answerQuery({ query: "how much water pressure at the bottom of a 30 ft tank" });
  assert.deepEqual([t.status, t.id, t.inputs.from, t.inputs.to], ["OK", "unit-converter", "ft_h2o", "psi"]);
  assert.ok(Math.abs(t.result.value - 12.99) < 0.01);
});

// 2026-12-13 eleventh sweep: never "0 cubic yards"; no stray area or block size.
test("a shape with no dimension refuses, and strays stay out", async () => {
  const c = await answerQuery({ query: "how many sonotubes can i fill with a yard of concrete" });
  assert.notEqual(c.status, "OK"); // answered 0 cubic yards
  const g = await answerQuery({ query: "how much grout to fill 8 inch block cores per 100 sq ft" });
  assert.equal(g.inputs?.core_area_in2, undefined); // 100 sq ft became a 14,400 in^2 core
  assert.equal(g.inputs?.core_spacing_in, undefined); // the 8 inch block is not a spacing
  assert.equal((await answerQuery({ query: "how long to run a sprinkler zone with 4 rotors at 3 gpm" })).inputs.zone_gpm, "12");
});

// 2026-12-13 zero-from-blank lens: a picked mode never answers all zeros.
test("a blank value in a picked mode asks rather than answering zero", async () => {
  const { computeElevationPressureLoss } = await import("../../calc-fire.js");
  const { computeSineBar } = await import("../../calc-layout.js");
  assert.match(computeElevationPressureLoss({ mode: "floors" }).error, /floors/);
  assert.equal(computeElevationPressureLoss({ mode: "feet", value: 0 }).exact_psi, 0); // an explicit 0 still answers
  assert.match(computeSineBar({ solve_for: "angle", bar_length_in: 5 }).error, /stack/);
  assert.equal(computeSineBar({ solve_for: "angle", bar_length_in: 5, stack_height_in: 0 }).angle_deg, 0);
  const r = await answerQuery({ query: "pressure lost going up 3 floors" });
  assert.deepEqual([r.status, r.id, r.inputs.value], ["OK", "elevation-pressure-loss", 3]);
  assert.ok(Math.abs(r.result.exact_psi - 13.02) < 1e-9);
});

// 2026-12-13 twelfth sweep: commercial lighting and framing counts.
test("lumen method reads a warehouse plan, foot-candles, CU and LLF", async () => {
  const a = await answerQuery({ query: "how many lights for a 50x100 warehouse at 30 footcandles" });
  assert.deepEqual([a.inputs.area_sqft, a.inputs.target_fc, a.inputs.llf], ["5000", "30", undefined]); // 50 was LLF
  const b = await answerQuery({ query: "how many high bays for a 100x200 warehouse at 30 fc with 20000 lumen fixtures cu 0.8 llf 0.8" });
  assert.deepEqual([b.status, b.result.count], ["OK", 47]);
  const h = await answerQuery({ query: "how many joist hangers for 20 joists" });
  assert.equal(h.inputs?.ends_per_joist, undefined); // 20 joists is not 20 hung ends per joist
});

// 2026-12-13 thirteenth sweep: shop, auto and money questions.
test("showers, plate, gas price, taxed amount and a monthly payment read right", async () => {
  const s = await answerQuery({ query: "what size tankless water heater for 2 showers" });
  assert.equal(s.inputs?.recovery_gph, undefined); // 2 showers became a 2 gph recovery
  const w = await answerQuery({ query: "what wire speed for 0.035 mig on 1/4 inch steel" });
  assert.deepEqual([w.inputs?.wire_dia_in, w.inputs?.wfs_in_min], ["0.035", undefined]);
  const g = await answerQuery({ query: "how much does it cost to drive 500 miles at 25 mpg and 3.50 gas" });
  assert.deepEqual([g.status, g.result.fuel_cost], ["OK", 70]);
  const t = await answerQuery({ query: "how much is 3 percent sales tax on 1500" });
  assert.deepEqual([t.status, t.result.tax], ["OK", 45]);
  const p = await answerQuery({ query: "what is my monthly payment on 300000 at 7 percent for 30 years" });
  assert.deepEqual([p.id, Math.round(p.result.monthly_payment)], ["loan-payment", 1996]);
});

// 2026-12-13 fourteenth sweep: home-project takeoffs.
test("thinset, rail fence and fertilizer grades read right", async () => {
  const a = await answerQuery({ query: "how many bags of thinset for 300 sq ft" });
  assert.deepEqual([a.status, a.id, a.result.bags], ["OK", "thinset-coverage", 6]); // asked for a bag weight
  const b = await answerQuery({ query: "how much thinset do i need for 150 sq ft with a 1/2 inch trowel" });
  assert.deepEqual([b.inputs.trowel, b.result.bags], ["half", 4]); // 165 / 45
  const c = await answerQuery({ query: "how many rails for 100 ft of 3 rail fence" });
  assert.deepEqual([c.inputs.length_ft, c.inputs.rails_per_section], ["100", "3"]);
  const d = await answerQuery({ query: "how much fertilizer for 10000 sq ft at 1 lb nitrogen with 24-0-6" });
  assert.deepEqual([d.status, d.inputs.p_pct, d.inputs.k_pct], ["OK", 0, 6]);
  assert.ok(Math.abs(d.result.product_lb - 41.6667) < 1e-3);
});

// 2026-12-13 metric sweep: plans in metres, metric tonnes, container volumes.
test("metric plans, tonnes and container volumes read right", async () => {
  const { canonicalUnit } = await import("../../field-units.js");
  assert.equal(canonicalUnit("tonnes"), "tonne"); // was the 2,000-lb ton
  assert.equal(canonicalUnit("square metres"), "m2");
  assert.equal(canonicalUnit("cubic metres"), "m3");
  const c = await answerQuery({ query: "how many cubic metres of concrete for a 6m x 4m slab 100mm thick" });
  assert.equal(c.status, "OK");
  assert.ok(Math.abs(c.result.cubic_feet / 35.3146667 - 2.4) < 1e-4); // 6 x 4 x 0.1 m
  const p = await answerQuery({ query: "how much paint for a 4m x 5m room with 2.5m ceilings" });
  assert.equal(p.status, "OK");
  assert.ok(Math.abs(p.inputs.wall_height_ft - 8.2021) < 1e-3);
  const r = await answerQuery({ query: "how much paint for a 13 by 16 ft room with 8 ft ceilings" });
  assert.deepEqual([r.inputs.room_length_ft, r.inputs.room_width_ft], [13, 16]); // read 16 as the width only
  const d = await answerQuery({ query: "how many litres in a 55 gallon drum" });
  assert.equal(d.id, "unit-converter"); // gave the drum's weight
  assert.ok(Math.abs(d.result.value - 208.198) < 1e-3);
});

// 2026-12-13 unit-edge sweep: a temperature span is a rise; dew point.
test("from A to B degrees fills a lone rise box with the difference", async () => {
  const w = await answerQuery({ query: "how many btu to heat 50 gallons of water from 50 to 120 degrees" });
  assert.deepEqual([w.id, w.inputs.dT_F, w.result.Q_btu], ["pool-heater-btu", 70, 29190]); // read a 120 F rise
  const p = await answerQuery({ query: "btu to heat a 20000 gallon pool from 70 to 82" });
  assert.equal(p.inputs.dT_F, 12);
  const d = await answerQuery({ query: "what is the dew point at 75 degrees and 50 percent humidity" });
  assert.equal(d.id, "psychrometric");
  assert.ok(Math.abs(d.result.dew_point_F - 55.1) < 0.1);
});

// 2026-12-13 span lens: every lone rise box takes the difference, in its own unit.
test("a temperature span fills a rise box beside other temperatures, in the box's unit", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync("data/fields")) { if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync("data/fields/" + f)).tiles); }
  assert.equal(queryFill("from 50 to 120 degrees", T["defrost-cycle-sizing"]).filled.coil_temp_rise_f, "70"); // read 120
  assert.equal(queryFill("from 50 to 120 degrees", T["secondary-glycol-loop"]).filled.delta_t_f, "70");
  assert.equal(queryFill("from 50 to 120 F", T["motor-overload-sizing"]).filled.rise_C, "38.888889"); // read 21.1 C
});

// 2026-12-13: a temperature DIFFERENCE converts by the scale alone.
test("a 20 C rise is a 36 F rise, while a 25 C reading is 77 F", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync("data/fields")) { if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync("data/fields/" + f)).tiles); }
  assert.equal(queryFill("temperature rise 20 °C", T["pool-heater-btu"]).filled.dT_F, "36"); // was 68
  assert.equal(queryFill("design delta-t 10 degrees c", T["chilled-water-delta-t"]).filled.design_delta_t_f, "18");
  assert.equal(queryFill("dew point at 25 degrees c and 50 percent humidity", T["psychrometric"]).filled.temperature_F, "77");
  assert.equal(queryFill("embrittlement range low 250 degrees c", T["tempering-temperature"]).filled.embrittlement_low_f, "482");
});

// 2026-12-13 fraction lens: "80%" into a box that holds a fraction is 0.8.
test("a percent fills a fraction box as a fraction", async () => {
  const b = await answerQuery({ query: "breaker size for 10 kw at 240 volts single phase power factor 80%" });
  assert.equal(b.inputs.power_factor, 0.8); // was 80
  const o = await answerQuery({ query: "off grid battery 10 kwh a day 2 days autonomy 90% round trip efficiency 80% depth of discharge 48 v" });
  assert.equal(o.status, "OK");
  assert.deepEqual([o.inputs.daily_load_wh, o.inputs.days_autonomy, o.inputs.dod_limit, o.inputs.round_trip_efficiency, o.inputs.system_voltage_v], [10000, 2, 0.8, 0.9, 48]);
  assert.ok(Math.abs(o.result.nameplate_wh - 27777.78) < 0.01);
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync("data/fields")) { if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync("data/fields/" + f)).tiles); }
  // ...but never a mi/kWh efficiency or a map-scale denominator.
  assert.equal(queryFill("Vehicle efficiency at the battery 80%", T["ev-range-per-hour"]).filled.vehicle_efficiency_mi_per_kwh, "80");
});

// 2026-12-13 reverse lens: a bare fraction into an efficiency PERCENT box is x100.
test("efficiency 0.85 fills an efficiency percent box as 85", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync("data/fields")) { if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync("data/fields/" + f)).tiles); }
  assert.equal(queryFill("battery charge time 100 ah charger 10 amps efficiency 0.85", T["battery-charge-time"]).filled.efficiency_pct, "85"); // was 0.85%
  assert.equal(queryFill("battery charge time efficiency 85%", T["battery-charge-time"]).filled.efficiency_pct, "85");
  assert.equal(queryFill("cattle stocking utilization 0.4", T["cattle-stocking-rate"]).filled.utilization_pct, "40");
});

// 2026-12-13 sign lens: a sign in words is a sign.
test("minus, negative, the typographic minus and below zero keep the sign", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync("data/fields")) { if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync("data/fields/" + f)).tiles); }
  const rows = T["turbine-density-correction"];
  for (const p of ["minus 10 degrees", "negative 10 degrees", "−10°F", "10 below zero"])
    assert.equal(queryFill(`air temperature ${p}`, rows).filled.air_temp_f, "-10", p); // read +10
  // An en dash is punctuation, not a sign.
  assert.notEqual(queryFill("air temperature – 10 degrees", rows).filled.air_temp_f, "-10");
});

// 2026-12-13 number-words lens: words and shorthand become digits.
test("numbers in words and shorthand read as digits, labels and kinds stay words", async () => {
  const p = await answerQuery({ query: "what is 15 percent of 2.5k" });
  assert.deepEqual([p.inputs.number, p.result.result ?? p.result.value ?? p.result.part], [2500, p.result.result ?? p.result.value ?? p.result.part]); // took 2.5
  assert.equal(p.inputs.number, 2500);
  const l = await answerQuery({ query: "monthly payment on a 350k loan at 6.5 percent for 30 years" });
  assert.equal(l.inputs.principal, 350000);
  const c = await answerQuery({ query: "how many yards of concrete for a ten by ten slab four inches thick" });
  assert.deepEqual([c.status, c.inputs.length_ft, c.inputs.thickness_in], ["OK", 10, 4]);
  const e = await answerQuery({ query: "cost to run a fifteen hundred watt heater eight hours a day at 15 cents" });
  assert.deepEqual([e.inputs.watts, e.inputs.hours_per_day], [1500, 8]);
  const h = await answerQuery({ query: "what is a half inch in mm" });
  assert.ok(Math.abs(h.result.value - 12.7) < 1e-9);
  const { spellNumbers } = await import("../../query-fill.js");
  assert.equal(spellNumbers("150 amps 480 three phase"), "150 amps 480 three phase"); // a kind, not a 3
  assert.equal(spellNumbers("one 20 amp circuit"), "one 20 amp circuit");
  assert.equal(spellNumbers("2K paint mix"), "2K paint mix");
  assert.equal(spellNumbers("1-1/4 inch emt"), "1-1/4 inch emt"); // trade sizes match as written
  assert.equal(spellNumbers("confined on three sides", new Set(["three", "sides"])), "confined on three sides");
});

// 2026-12-13 number-format lens: foot marks, ranges, stud lengths, round pools.
test("foot-marked plans, stud lengths, ranges and round pools read right", async () => {
  const c = await answerQuery({ query: "how many yards of concrete for a 20'x20' slab 4\" thick" });
  assert.deepEqual([c.status, c.inputs.length_ft, c.inputs.width_ft], ["OK", 20, 20]);
  const s = await answerQuery({ query: "how many 8' studs for a 24' wall at 16\" oc" });
  assert.equal(s.inputs.wall_length_ft, 24); // was 8
  const r = await answerQuery({ query: "how many squares for a roof between 1800 and 2000 sq ft" });
  assert.notEqual(r.inputs?.footprint_ft2, 2000); // a range is not two values
  const p = await answerQuery({ query: "how many gallons in an 18 x 52 round above ground pool" });
  assert.deepEqual([p.inputs.diameter_ft, Math.round(p.result.gallons)], [18, 8249]);
  const m = await answerQuery({ query: "monthly payment on $250,000.00 at 6.25% for 30 years" });
  assert.equal(m.id, "loan-payment");
});

// 2026-12-13: room AC size and dirt-in-a-hole questions reach their calculators.
test("btu for a room and yards of dirt in a hole route", async () => {
  assert.equal((await answerQuery({ query: "how many btu for a 1000 square foot room" })).id, "manual-j-cooling"); // was spl-distance / none
  assert.equal((await answerQuery({ query: "what size ac for 1000 sq ft" })).id, "manual-j-cooling");
  const h = await answerQuery({ query: "how many yards of dirt in a 3x3x2.5 hole" });
  assert.deepEqual([h.id, h.inputs.depth_ft], ["excavation", 2.5]);
});

// 2026-12-13 trade batch 43: lower-case R-value, lumens per room, house wall area.
test("r38, lumens for a room, and a house's wall area are read", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { activeRows } = await import("../../query-fill.js");
  const fill = async (id, q) => {
    const r = await answerQuery({ query: q });
    assert.equal(r.id, id, q);
    return r.inputs;
  };
  assert.equal(Number((await fill("blown-insulation-coverage", "how many bags of blown insulation for 1000 sq ft at r38")).target_r), 38);
  assert.equal(Number((await fill("siding-takeoff", "how many square feet of siding for a 30x40 house with 10 ft walls")).wall_area_sf), 1400);
  assert.equal(Number((await fill("lumen-method", "how many lumens for a 12x12 kitchen")).area_sqft), 144);
  assert.ok(queryFill && activeRows);
});

// 2026-12-13 trade-business batch: money written in words.
test("2000 in materials, 5000 a month overhead, and a 40000 truck are money", async () => {
  const t = await answerQuery({ query: "how much to charge for a job with 2000 in materials and 20 hours labor at 75 an hour" });
  assert.equal(Number(t.inputs.material_cost), 2000); // was read as 2,000 inches
  const o = await answerQuery({ query: "how much overhead per hour with 5000 a month overhead and 160 billable hours" });
  assert.equal(Number(o.inputs.annual_overhead), 60000);
  assert.equal(o.inputs.billable_hours ?? null, null); // 160 a month is not annual hours
  const d = await answerQuery({ query: "depreciation on a 40000 truck over 5 years" });
  assert.equal(Number(d.inputs.cost), 40000);
});

// 2026-12-13 landscaping/roofing/concrete batch.
test("half/quarter acre, a footing's length first, and a rafter's run from the building width", async () => {
  assert.equal(Number((await answerQuery({ query: "how many pallets of sod for a half acre" })).inputs.lawn_ft2), 21780);
  assert.equal(Number((await answerQuery({ query: "how much fertilizer for a quarter acre lawn" })).inputs.area_ft2), 10890);
  const f = await answerQuery({ query: "how many yards of concrete for a 100 ft footing 2 ft wide 1 ft deep" });
  assert.deepEqual([f.status, f.inputs.length_ft], ["OK", 100]);
  const r = await answerQuery({ query: "how long should a rafter be for a 24 ft wide house with a 6/12 pitch" });
  assert.deepEqual([r.id, r.inputs.horizontal_span_ft], ["rafter", 12]); // half the width
  assert.ok(Math.abs(r.result.rafter_length_ft - 12 * Math.sqrt(1 + 0.25)) < 1e-9);
});

// 2026-12-13 shop batch: stock length, sheet thickness, bend radius, drill rpm.
test("a pipe's length, a sheet's thickness and bend radius, and drill rpm are read", async () => {
  const p = await answerQuery({ query: "how much does a 20 ft 4 inch schedule 40 steel pipe weigh" });
  assert.equal(p.inputs.length_in, 240);
  assert.ok(Math.abs(p.result.weight_total_lb - 216) < 1); // 10.79 lb/ft x 20
  const b = await answerQuery({ query: "what is the bend allowance for 0.125 aluminum at 90 degrees with a 0.25 radius" });
  assert.deepEqual([b.inputs.thickness_in, b.inputs.inside_radius_in], [0.125, 0.25]);
  const r = await answerQuery({ query: "what rpm for a 1/2 inch drill in steel" });
  assert.deepEqual([r.id, r.status], ["speeds-feeds", "OK"]);
  assert.notEqual((await answerQuery({ query: "what is the compression ratio for a refrigeration compressor" })).id, "displacement-cr");
});

// 2026-12-13 farm batch: a spray volume in gallons per acre is not the tank.
test("a 300 gallon tank at 20 gallons per acre reads both, and rain runoff routes", async () => {
  const t = await answerQuery({ query: "how many acres can i spray with a 300 gallon tank at 20 gallons per acre" });
  assert.deepEqual([t.id, Number(t.inputs.tank_gal), Number(t.inputs.spray_volume_gpa)], ["tank-mix", 300, 20]); // tank was 20
  const r = await answerQuery({ query: "how much rain runs off a 2000 sq ft roof in a 1 inch rain" });
  assert.deepEqual([r.id, r.inputs.catchment_ft2], ["rainwater-yield", 2000]);
});

// 2026-12-13 unit-select veto lens: only real unit dropdowns veto, and only
// numbers they can govern; "50:1" is a ratio of 50.
test("the units-dropdown veto spares pH, mg/L, fountain and brick counts; 50:1 is 50", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  const lsi = queryFill("ph 7.5 calcium hardness 250 alkalinity 100", T["langelier-index"]).filled;
  assert.deepEqual([lsi.ph, lsi.ca_mgl, lsi.alk_mgl], ["7.5", "250", "100"]);
  assert.equal(queryFill("2 drinking fountains, wheelchair spout 36 in", T["drinking-fountain-check"]).filled.units_provided, "2");
  assert.equal(queryFill("how much mortar for 500 units", T["mortar-mix"]).filled.unit_count, "500");
  assert.equal(queryFill("max hp for 8 injectors at 80% duty", T["injector-max-hp"]).filled.n_cyl, undefined); // still vetoed: not 80
  const t = await answerQuery({ query: "how much oil for 50:1 mix in 2.5 gallons" });
  assert.deepEqual([t.inputs.ratio, t.inputs.fuel_amount, t.result.oil_oz], [50, 2.5, 6.4]); // ratio was 1
});

// 2026-12-13 duration lens: a compound duration is one number (135 time
// boxes filled only its first part).
test("1 hr 30 min, 1:30 hours and an hour and a half are 1.5 hours", async () => {
  const { spellNumbers } = await import("../../query-fill.js");
  for (const s of ["1 hr 30 min", "1 hour and 30 minutes", "1:30 hours", "an hour and a half"]) assert.equal(spellNumbers(s), "1.5 hours", s);
  assert.equal(spellNumbers("4 minutes 15 seconds"), "4.25 minutes");
  assert.equal(spellNumbers("24 hr, 120 min"), "24 hr, 120 min"); // two values
  assert.equal(spellNumbers("2 hours 90 minutes"), "2 hours 90 minutes"); // not a clock part
  assert.equal(spellNumbers("5 m 30 s"), "5 m 30 s"); // m may be meters
  assert.equal(spellNumbers("at 3:30 pm"), "at 3:30 pm");
  const r = await answerQuery({ query: "how long will a 100ah battery last at 1 hr 30 min rated" });
  assert.ok(!r.inputs || r.inputs.rated_hours === undefined || Number(r.inputs.rated_hours) === 1.5);
});

// 2026-12-13 compound weight and volume lenses, and a solve-for move that
// dropped the unit.
test("5 lb 8 oz, 2 gal 2 qt and quarts read whole; tank 10 liters is not 10 gal", async () => {
  const { spellNumbers, queryFill } = await import("../../query-fill.js");
  assert.equal(spellNumbers("5 lb 8 oz"), "5.5 lb"); // 174 boxes filled 5
  assert.equal(spellNumbers("5 lb, 8 oz"), "5 lb, 8 oz");
  assert.equal(spellNumbers("2 gal 2 qt"), "2.5 gallons"); // 76 boxes filled 2
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  const close = (a, b) => Math.abs(Number(a) - b) < 1e-6;
  assert.ok(close(queryFill("Tank 10 liters", T["fuel-range"]).filled.tank_gal, 2.64172052381)); // was 10
  assert.ok(close(queryFill("Tank 10 quarts", T["fuel-range"]).filled.tank_gal, 2.5));
});

// 2026-12-13 metric lens: a spaced "m", "m2", "m3" and l/s, km/h are units.
test("3 m, 20 m2, 2 m3, 100 l/s and 50 km/h convert, never fill as feet or cfm", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  const close = (a, b) => Math.abs(Number(a) - b) < 1e-6 * Math.max(1, b);
  assert.ok(close(queryFill("Length 3 m", T["voltage-drop"]).filled.length_ft, 9.842519675)); // was 3
  assert.ok(close(queryFill("Area 20 m2", T["lighting-density"]).filled.area_ft2, 215.2782083)); // was 20
  assert.ok(close(queryFill("Room volume 2 m3", T["combustion-air"]).filled.room_volume_ft3, 70.6293334)); // was 2
  // A tile with a minutes box: "m" may be minutes, so the number stays unread.
  assert.equal(queryFill("Planned depth 30 m", T["no-decompression-limit"]).filled.planned_depth_ft, undefined);
});

// 2026-12-13 spaced one-letter unit lens: "500 g", "10 l", "90 s", "5 h",
// "500 w" convert instead of filling in the box's own unit.
test("a spaced one-letter unit converts; a spaced article is not amps", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  const close = (a, b) => Math.abs(Number(a) - b) < 1e-6 * Math.max(1, b);
  const tank = T["generator-fuel-runtime"].find((r) => r.d === "tank_capacity_gal").l;
  assert.ok(close(queryFill(`${tank} 10 l`, T["generator-fuel-runtime"]).filled.tank_capacity_gal, 2.6417205238)); // was 10
  const kw = T["power-triangle"].find((r) => r.d === "kw").l;
  assert.ok(close(queryFill(`${kw} 500 w`, T["power-triangle"]).filled.kw, 0.5)); // was 500
  const hrs = T["battery-runtime"].find((r) => r.d === "rated_hours").l;
  assert.ok(close(queryFill(`${hrs} 90 s`, T["battery-runtime"]).filled.rated_hours, 0.025)); // was 90
});

// 2026-12-13: a spaced one-letter unit of ANOTHER family is refused, not
// read in the box's unit ("5 h" filled 5 ft in 305 length boxes).
test("a spaced unit of another family never fills a box", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  const len = T["voltage-drop"].find((r) => r.d === "length_ft").l;
  assert.equal(queryFill(`${len} 5 h`, T["voltage-drop"]).filled.length_ft, undefined);
  const amps = T["voltage-drop"].find((r) => r.d === "current_A").l;
  assert.equal(queryFill(`${amps} 120 v`, T["voltage-drop"]).filled.current_A, undefined);
  assert.equal(queryFill(`${amps} 20 a`, T["voltage-drop"]).filled.current_A, "20");
});

// 2026-12-13 rate lens: "20 lb per ft" is a rate, not a 20 lb weight.
test("a rate over a quantity only fills a per box", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  const id = Object.keys(T).find((k) => T[k].filter((r) => r.k === "number" && r.u === "lb").length === 1 && T[k].some((r) => r.d === "tension_lb"));
  const row = T[id].find((r) => r.u === "lb");
  assert.equal(queryFill(`${row.l} 20 lb per ft`, T[id]).filled[row.d], undefined);
  assert.equal(queryFill(`${row.l} 20 lb`, T[id]).filled[row.d], "20");
});

// 2026-12-13 home-electrical batch: unitless rating boxes read their watts/volts.
test("60 watt bulbs, 400 watt panels and 480 to 208 fill their boxes", async () => {
  const l = await answerQuery({ query: "how many lights on a 15 amp circuit with 60 watt bulbs" });
  assert.deepEqual([l.inputs.device_w, l.result.devices_continuous], [60, 24]); // 1,440 W / 60 W
  const p = await answerQuery({ query: "how many solar panels for a 10 kw system with 400 watt panels" });
  assert.equal(Number(p.inputs.module_w), 400);
  const t = await answerQuery({ query: "what size transformer for 45 kva at 480 to 208" });
  assert.deepEqual([Number(t.inputs.primary_V), Number(t.inputs.secondary_V)], [480, 208]);
});

// 2026-12-13: watt-hour and amp-hour labels read their unit, so kWh and mAh convert.
test("kwh fills a Wh box and mah fills an Ah box, converted", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  assert.equal(queryFill("daily load 5 kwh", T["off-grid-battery"]).filled.daily_load_wh, "5000");
  assert.equal(queryFill("20000 mah battery", T["battery-runtime"]).filled.amp_hours, "20");
});

// 2026-12-13: an activity word after volts does not veto the voltage box.
test("12 volts running a load is still the system voltage", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  const f = queryFill("a 100 ah battery at 12 volts running a 300 watt load", T["battery-runtime"]).filled;
  assert.deepEqual([f.amp_hours, f.system_V, f.load_W], ["100", "12", "300"]);
});

// 2026-12-13 plumbing batch: a run in feet is never a pipe diameter, and a
// number right after a label keeps its unit.
test("feet never fill a diameter; a label-adjacent number keeps its unit", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  const p = queryFill("what pipe size for 20 gpm over 100 feet", T["pipe-velocity"]).filled;
  assert.deepEqual([p.flow_gpm, p.diameter_in], ["20", undefined]); // was 1200 in
  assert.equal(queryFill("Bore 2 ft", T["compressor-displacement"]).filled.bore_in, "24"); // was 2 in: a named bore converts
  assert.equal(queryFill("bore of 4 and stroke 3.5", T["compressor-displacement"]).filled.bore_in, "4");
  const feed = T["crusher-reduction-ratio"].find((r) => r.d === "feed_size_in");
  assert.equal(queryFill(`${feed.l} 2 ft`, T["crusher-reduction-ratio"]).filled.feed_size_in, "24"); // was 2
});

// 2026-12-13: a house line's static psi is not a hydrant pitot reading.
test("a pipe at 60 psi is not a pitot reading; a hydrant question still answers", async () => {
  const p = await answerQuery({ query: "what is the flow rate of a 3/4 inch pipe at 60 psi" });
  assert.notEqual(p.id === "hydrant-flow" && p.status === "OK", true); // was 117 gpm
  const h = await answerQuery({ query: "how many gpm from a 2.5 inch hydrant outlet at 40 psi pitot" });
  assert.equal(h.id, "hydrant-flow");
  assert.equal(Math.round(h.result.flow_gpm), 1061);
});

// 2026-12-13 subject lens: a household's kWh is not an EV battery.
test("a monthly kwh bill is not charged as an EV battery", async () => {
  const b = await answerQuery({ query: "what is my monthly electric cost using 900 kwh at 14 cents" });
  assert.notEqual(b.id === "ev-charge-cost" && b.status === "OK", true); // was $114.55, not $126
  const e = await answerQuery({ query: "how much does it cost to charge an ev with a 60 kwh battery at 13 cents" });
  assert.equal(e.id, "ev-charge-cost");
  assert.equal(e.inputs.battery_capacity_kwh, 60);
});

// 2026-12-13 mixed-trade batch: a joist's load goes to lumber spans, and a
// wood member's nominal size fills its dressed section.
test("joist hold -> lumber spans; a 2x4 column is 1.5 x 3.5", async () => {
  const j = await answerQuery({ query: "how much weight can a 2x10 joist hold over 14 feet" });
  assert.equal(j.id, "lumber-spans");
  assert.equal(j.inputs.nominal_size, "2x10");
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  const c = queryFill("how much weight can a 2x4 hold", T["column-buckling-wood"]).filled;
  assert.deepEqual([c.b_in, c.d_in], ["1.5", "3.5"]); // was 2 x 4
  const g = queryFill("a 2x6", T["glulam-volume-factor"]).filled;
  assert.notEqual(g.width_in, "1.5"); // glulam is not dressed lumber
});

// 2026-12-13: a post's height is its unbraced length; a beam's is not.
test("a 4x4 post 8 feet tall is 96 in unbraced", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  const c = queryFill("how much weight can a 4x4 post hold 8 feet tall", T["column-buckling-wood"]).filled;
  assert.deepEqual([c.b_in, c.d_in, c.le_in], ["3.5", "3.5", "96"]);
  assert.equal(queryFill("a beam 8 feet tall", T["steel-beam-ltb"]).filled.lb_ft, undefined);
});

// 2026-12-13: stain and primer phrasings reach paint coverage.
test("gallons of stain for a deck reaches paint coverage", async () => {
  const s = await answerQuery({ query: "how many gallons of stain for 400 sq ft of deck" });
  assert.equal(s.id, "paint-coverage");
  assert.equal(s.inputs.area_ft2, 400);
  const p = await answerQuery({ query: "how many square feet does a gallon of primer cover" });
  assert.equal(p.id, "paint-coverage");
});

// 2026-12-13 automotive batch: a driving range is not a hose fill, a quarter
// tank is a quarter of it, and a target rpm is not the motor's.
test("a quarter tank's range; a target rpm is not the motor rpm", async () => {
  const r = await answerQuery({ query: "how far can i drive on a quarter tank with a 20 gallon tank at 18 mpg" });
  assert.equal(r.id, "fuel-range"); // was hose-fill-time, answered from its default bucket test
  assert.equal(r.result.range_mi, 90);
  const e = await answerQuery({ query: "how long to empty a 1000 gallon tank at 10 gpm" });
  assert.equal(e.id, "hose-fill-time");
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  assert.notEqual(queryFill("what pulley size to slow a 1725 rpm motor to 600 rpm", T["belt-pulley"]).filled.motor_rpm, "600");
  assert.equal(queryFill("a 1750 rpm motor with a 2 inch and 6 inch pulley", T["belt-pulley"]).filled.motor_rpm, "1750");
});

// 2026-12-13: torque written with a space ("300 lb ft", "250 ft lbs").
test("300 lb ft of torque at 5000 rpm is 285.6 hp", async () => {
  const r = await answerQuery({ query: "how much horsepower does 300 lb ft of torque at 5000 rpm make" });
  assert.equal(r.status, "OK");
  assert.equal(r.inputs.torque_lbft, 300);
  assert.equal(Math.round(r.result.hp * 10) / 10, 285.6); // 300 x 5000 / 5252
});

// 2026-12-13: "A per B" is the table's A/B unit.
test("btu per hour, ft per min and mg per l fill their boxes", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  const one = (u) => Object.entries(T).find(([, rows]) => rows.filter((r) => r.k === "number" && r.u === u).length === 1);
  for (const [u, spoken] of [["btuh", "btu per hour"], ["fpm", "ft per min"], ["mg/l", "mg per l"], ["lbhr", "lb per hr"]]) {
    const [id, rows] = one(u);
    const row = rows.find((r) => r.k === "number" && r.u === u);
    assert.equal(queryFill(`${row.l} 7 ${spoken}`, rows).filled[row.d], "7", `${id} ${spoken}`);
  }
});

// 2026-12-13: a rate spelled out in words is its unit.
test("gallons per minute, pounds per square inch, miles per hour, parts per million", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  const one = (u) => Object.entries(T).find(([, rows]) => rows.filter((r) => r.k === "number" && r.u === u).length === 1);
  for (const [u, spoken] of [["gpm", "gallons per minute"], ["psi", "pounds per square inch"], ["mph", "miles per hour"], ["cfm", "cubic feet per minute"], ["pcf", "pounds per cubic foot"], ["ppm", "parts per million"]]) {
    const [id, rows] = one(u);
    const row = rows.find((r) => r.k === "number" && r.u === u);
    assert.equal(queryFill(`${row.l} 7 ${spoken}`, rows).filled[row.d], "7", `${id} ${spoken}`);
  }
});

// 2026-12-13: per-time shorthand and "a day" labels.
test("8 hrs/day and 8 hours daily fill an hours-a-day box", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  for (const q of ["8 hrs/day", "8 hours daily", "8 hours a day"]) {
    assert.equal(queryFill(q, T["appliance-energy-cost"]).filled.hours_per_day, "8", q);
    assert.equal(queryFill(q, T["ac-energy-use"]).filled.hours_per_day, "8", q); // "runs a day"
  }
});

// 2026-12-13: temperature scales in words and a bare C.
test("72 degrees fahrenheit, 22 celsius, 22 centigrade and 22 C fill a temperature box", async () => {
  const { queryFill } = await import("../../query-fill.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const T = {};
  for (const f of readdirSync(new URL("../../data/fields/", import.meta.url))) if (f !== "manifest.json") Object.assign(T, JSON.parse(readFileSync(new URL("../../data/fields/" + f, import.meta.url))).tiles);
  const rows = T["glycol-mix"];
  for (const [q, want] of [["Target protection 72 degrees fahrenheit", "72"], ["Target protection 72 deg", "72"], ["Target protection 22 celsius", "71.6"], ["Target protection 22 centigrade", "71.6"], ["Target protection 22 C", "71.6"]])
    assert.equal(queryFill(q, rows).filled.target_burst_F, want, q);
  // A difference converts as a difference: 22 C of rise is 39.6 F.
  assert.equal(queryFill("Temperature rise 22 C", T["pool-heater-size"]).filled[T["pool-heater-size"].find((r) => r.u === "degf").d], "39.6");
});
