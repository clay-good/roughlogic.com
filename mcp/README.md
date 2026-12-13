# roughlogic MCP server

A local, zero-dependency [Model Context Protocol](https://modelcontextprotocol.io)
server that exposes the roughlogic catalog of **2,335 trades calculators**
(electrical, plumbing, HVAC, construction, restoration, and more) to any MCP
client — Claude Code, Claude Desktop, Cursor, and the like.

It runs entirely on your machine over stdio. No hosting, no network, no install
step, no dependencies beyond Node 18+.

## Tools

The catalog is exposed as five meta-tools (not one tool per calculator, which
would overwhelm a client's tool list):

| Tool | Purpose |
| --- | --- |
| `search_calculators` | Find calculators by keyword and/or trade. Call with no arguments for a trade overview with counts. |
| `describe_calculator` | Input fields with labels, select options, units, and min/max; the outputs; a publisher-verified worked example; the cited source; and any limitation banner. |
| `run_calculator` | Evaluate a calculator with your own inputs. Returns the raw result plus rendered outputs (units + display strings), warnings (out-of-range values, a fraction in a whole-number field, unknown keys, an infinite result, and any input left out that has no default), the limitation banner, and `steps`: the website's "Show the steps" rows, built by the page's own `stepRows` (each input under its field label, then every worked value), so the row logic cannot drift between the two surfaces. Not literally row for row on every tile: the page lists one row per CONTROL a person filled, the door one per compute INPUT, and where a renderer assembles several boxes into one argument -- conduit-fill's three conductor controls become one `conductors` list -- the counts differ. A structured value is printed the way that tile's own caption describes it ("28,40; 16,25" for "one per line as FLC,branch-device"). A calculation that cannot produce a finite number returns `result.error` rather than nulls, and no steps. Checkbox inputs accept true/false, yes/no, on/off and 1/0. With no inputs, the worked example is run. |
| `answer_query` | **Answer a plain-language question in one call.** Picks the calculator, extracts the values out of the question, and computes: `voltage drop 120v 150 ft 12 awg copper 20a` returns 11.85 V without a `describe` round trip. A question that is only a unit conversion ("convert 100 psi to bar", "how many square feet in an acre") goes straight to `unit-converter` with its category, value, from and to read from the words, since that tile builds its unit lists at render time and no schema carries them. Returns `MISSING_INPUTS` naming what it still needs rather than a bare refusal (including when the calculator ran and refused the values read from the question: its own message comes back in `error`, never under `OK`), `NO_VALUES` when the question named a calculator that takes inputs but carried no numbers, and `NO_MATCH` otherwise. The 20 tiles that take no inputs at all -- OSHA Top-10, the knot and hand-signal references, the GFCI/AFCI table -- answer from their own content with `via: "reference"`, since asking such a tile for values would point at an empty list. That set is exactly the 20 pages the site prerenders as reference cards, and it is arrived at independently on each side. A calculator whose input is FREE TEXT rather than a number cannot be filled from a question, and there are 13 of them: a chemical formula, a primer or codon sequence, a paragraph to score, a close date, or a list of numbers typed as one blob (`statistics-quickread`, `one-way-anova`). "molecular weight of C6H12O6" picks `molecular-weight` correctly and still answers `NO_VALUES`, because reading a word out of a question as a value is the one thing this surface will not do -- a widening of exactly that kind once returned a $400,000 purchase price nobody had supplied under `status: "OK"`. The refusal NAMES the calculator, so the remedy is one more call: send the text to `run_calculator` yourself. Reads the same `data/fields/` descriptors the website reads, so an agent and a person cannot disagree about what a tile needs. |
| `run_calculators` | Evaluate up to 50 `{ id, inputs }` calls in one request — for sweeps and comparisons. A bad item returns `{ id, error }` without failing the batch. |

Typical flow: `search_calculators({query:"voltage drop", trade:"electrical"})`
→ `describe_calculator({id:"voltage-drop"})` → `run_calculator({id:"voltage-drop",
inputs:{phase:"single", material:"copper", awg:"10", length_ft:150,
current_A:20, source_voltage_V:240}})`.

### What `run_calculator` tells you besides the answer

`warnings` is a list of `{ key, rule, message }`. A warning never blocks the
calculation; `result.error` does.

| `rule` | Meaning |
|---|---|
| `min` / `max` | the value is outside the range the page's field allows |
| `step` | a fraction in a whole-number field (2.5 in a count) |
| `unknown` | the key is not an input of this calculator; it was ignored and the default used |
| `missing` | an input was left out and has no default, so the calculator read it as blank |
| `unbounded` | a result value is infinite: unlimited by design, or a division by zero. JSON prints it as null; read the result's flags and verdict text |

A `null` -- or an empty string in a number, list or checkbox input, the same blank box -- sent for an input whose page box is prefilled means that box left as shown: the default
`describe_calculator` reports applies, and the reply names those keys in `defaulted`. An input whose
default is itself `null` keeps the null you send (ohms-law derives the values it is not given); an empty string in a number input with no default is read as that same `null`.

`result.error` is returned, with no numbers, when the calculator rejects the
inputs, when it cannot run on them at all, or when it would otherwise hand back
NaN. A select value that is not one of its options fails the tool call itself,
with the allowed values named. Checkbox inputs accept
true/false, yes/no, on/off and 1/0. Numbers may be sent as strings.

**Load limits, and what you get back when you hit one.** The server runs at
most 100 requests at a time and accepts a JSON-RPC batch of 1..50 messages.
Both limits shed WORK, never the RESPONSE: a request past the in-flight cap is
answered `-32000` ("Server busy ... Retry this request"), and an out-of-range
batch is answered once with `-32600` and a null id. The queue drains in
milliseconds, so retrying works. Until 2026-11-26 both were dropped in silence,
which left a client that merely pipelined -- as JSON-RPC permits -- waiting
forever on replies that were never coming: a sweep of this catalog got 101
answers out of 4,585 and no error to read. A notification carries no id and
nobody is waiting on it, so it is still dropped without a reply.

### Resources and prompts

The server also implements the MCP `resources/*` and `prompts/*` surfaces, so a
client can browse the catalog and start a common task without knowing the tool
names. Resources: `roughlogic://catalog` (trade overview), `roughlogic://trade/{trade}`
(one trade's calculators), and the template `roughlogic://calculator/{id}` (one
tile's full card). Prompts: `find-calculator`, `run-with-inputs`, and
`size-and-check` — plain templates with argument substitution, no model call.
A required argument that is missing is an error, not an empty slot: until
2026-09-04 `prompts/get` on `find-calculator` with no arguments returned
`Search the roughlogic catalog for "" with search_calculators`, which an agent
will act on. The error names both what the prompt wants and what it was given,
because a misspelled argument name looks exactly like a missing one.

The compute functions, their input shapes, and the example values are read
straight from the repo (`tools-data.js`, `test/fixtures/compute-map.js`,
`test/fixtures/worked-examples.json`), so the MCP surface can never drift from
the site.

Four tiles need more than that wiring to keep the promise, all for one reason:
they compute from a **data shard the browser fetches over HTTP**, and this door
runs in Node, where that fetch never resolves.

The first was `magnetic-declination`
computes from the World Magnetic Model, whose coefficients are a data shard the
browser fetches asynchronously; because the worked-example runner is
synchronous, the tile's compute-map entry is a zero-argument **wiring stub**
that returns the model's version stamp. That is the right contract for the
runner and was the wrong one for this door, in three places at once: a compute
with no parameters advertises no inputs, so `describe_calculator` named none of
the four values the tile's own page asks for; `answer_query` reads that empty
input list to decide a tile is a reference card, so *"magnetic declination at
latitude 25.76 longitude -80.19"* came back `status: OK` carrying the string
`"WMM-2025"`; and `run_calculator` spreads the caller's object into the compute,
so a latitude and a longitude handed to a function that takes nothing were
dropped in silence and that same stamp came back. The tile's own page had been
printing 7.56 deg for Denver the whole time.

This door runs in Node, where that shard is a file. It reads the same bundle the
page reads and calls the same engine the page calls, so the two now agree by
construction -- `run_calculator` on the page's own example returns 7.56 deg
declination, 65.88 deg inclination, 51,095 nT and -0.080 deg/yr, which is what
the page prints. Handed no coordinates at all, the model stamp alone comes back;
that is the tile's reference content, and the right answer to "which model is
bundled?".

The other three were quieter about it and worse off. `hud-fmr`, `loan-limits`
and `historical-pricing` each take their table as an input the page supplies
after a fetch, so **every `run_calculator` against them came back
`"shard not loaded."`** -- not a wrong answer, but no answer at all, for three
tiles the catalog advertises. Nothing caught it, because a bare `run` falls back
to the tile's own worked example and the fixture *carries the shard*: the door's
test suite exercised the one path where the input was already there. They read
the same files the page reads now, so asking for the San Francisco FMR area
returns the FY2026 two-bedroom rent of $3,604, the San Francisco County loan
limit returns $1,249,125, and each of the fourteen commodity series resolves
through `COMMODITIES` -- the page's own catalog of which file belongs to which
id, rather than a filename this door guesses at.

`shard` stays **declared and optional** on all three rather than hidden. Hiding
it was tried and reverted: it broke the two contracts that keep this door
honest -- that `describe_calculator` names every key the tile's own worked
example sets, and that `run_calculator` warns on a key the calculator cannot
receive. Declaring it optional satisfies both. The door fills it, a caller may
still override it, and the tile answers either way.

The tile's worked example is filled from the same published example object its
page's own "example" button uses, so `describe_calculator` demonstrates the case
the page demonstrates and a bare `run_calculator` computes a real declination
rather than restating the stub. That matters beyond the demo: an example that
names no inputs marks no field **required**, and `answer_query` reads
requiredness to decide whether it may run. Before this, *"declination at latitude
25.76 longitude -80.19"* filled the latitude, silently missed the longitude, and
answered `OK` anyway. It now returns `MISSING_INPUTS` naming the longitude.

Filling that longitude from the text needed one more fix, catalog-wide rather
than specific to this tile: `extractQuantities` read no number carrying a minus
sign, because the guard that stops the "2" in `12-2 romex` from being a quantity
made no distinction between a hyphen and a sign. A minus is now read as a sign
where nothing it could be joining sits in front of it -- start of string,
whitespace, or an opening bracket -- and as a hyphen otherwise. *"magnetic
declination at latitude 25.76 longitude -80.19"* answers -7.38 deg.

Input names come from the calculator's renderer schema where it has one, and
otherwise from its compute signature. Where the signature cannot be read — a
few take a bare object, a few collect a shape-dependent key set through a rest
element — the keys of the publisher-verified worked example fill the gap, so
`describe_calculator` names every value a caller must supply rather than
returning an empty list. `scripts/check-both-doors.mjs` holds the door to that
contract: every advertised name must be a key a caller can actually send, every
key the tile's own example sets must be advertised, and that example must run
clean through `run_calculator`. All three are checked for all 2,335 tiles on
every build.

All four warnings are swept over the whole catalog by the unit suite, which is
newer than the warnings themselves: the two range rules by
`test/unit/sign-typo-guard.test.js`, and `missing` plus the unknown-key rule by
`test/unit/mcp-catalog-schema.test.js`. `missing` holds on 716 omissions of a
required input. Two cases there look like holes and are not, so both are pinned
rather than left to be rediscovered: deleting a one-input tile's only key leaves
no inputs at all, which means "run the worked example" (16 tiles read as silent
for that reason alone), and `historical-pricing`'s `shard` is supplied by the
door itself, so nothing is missing when a caller omits it.

`run_calculator` also warns when it is handed a key the calculator cannot
receive. It spreads the caller's object into the compute, so an unrecognised
key is dropped silently and the tile answers from its defaults -- a confident
number built on a value the caller believes it supplied. A misspelling lands
that way. The warning is advisory and the result still comes back. Calculators
that legitimately take a shape-dependent key set are exempt, since their
accepted keys are not a fixed list. That exemption is decided by reading
the compute's own parameter list for a rest element, and as of 2026-11-26 it
covers exactly two calculators -- `square-footage` and `geometry`, both
`({ shape, ...dims })`. `test/unit/mcp-catalog-schema.test.js` pins that set by
name and requires each member to earn it from its signature, so a compute
refactored to collect a rest element cannot quietly stop warning. The same test
checks the opposite direction over the whole catalog: no calculator reports one
of its own worked-example keys as unknown, which would tell a caller a value it
really did supply had been ignored.

A number sent as a string (`"150"`) is converted to a number before the
compute runs, for any numeric field, the same as the page does. A compute
handed `"150"` would concatenate it or compare it as text. Select values
stay strings, so AWG `"12"` is still the select option `"12"`. A number
copied as a document prints it also converts: `"1,200"` and `"$250,000"`
on any numeric field, and `"6.5%"` on a field whose key names a percent. A
unit suffix (`"1200 ft"`) does not, because the unit may not be the field's,
so the compute refuses it. A checkbox
sent as `"true"` or `"false"` becomes the boolean; `"false"` would otherwise
be a truthy string and read as checked. List inputs get the same treatment,
element by element and field by field, following the worked example's shape.

Which fields are numeric is decided from three witnesses, in order: the kind the
tile's renderer declares, the type of the value its worked example passes there,
and the type of the compute parameter's own default. The third was added on
2026-11-26, because an OPTIONAL input is exactly the one a publisher's worked
example leaves out: 84 of the door's 296 kind-less parameters had no witness at
all, and `motor-vd-starting` answered a caller who sent `lrc_estimated: "false"`
with the caveat "LRC estimated as 6x FLA (no code letter entered - confirm
against the nameplate)" against a figure they had read off the nameplate. A
default types 28 of those 84; the other 56 declare no literal default, and a
value sent there is passed through as typed.

Those 56 are mostly **conditionally rendered** boxes -- concrete's column and
footing dimensions, metal-weight's per-shape dimensions, layout-squaring's
diagonals -- which the renderer declares per shape and the schema extractor
reads for the one shape the worked example uses. Sending a number as a string
there answers identically on every one of them, because the computes read their
inputs through `Number()`; three echo the caller's own string back in a numeric
field (`friction-loss::internal_diameter_in`,
`hydrostatic-test::multiplier`, `dehumidifier::expected_pints_per_day`). That is
checked rather than assumed, and the check found one place it was not true:
`magnetic-declination` guarded its bearing conversion with
`Number.isFinite(bearing_deg)`, stricter than the compute it guards, so a
caller's `"7"` dropped `converted_bearing_deg` from the answer in silence while
the declination and intensities came back looking complete. Fixed 2026-11-26. A list or object parameter is
published with no kind on purpose -- `number | select | checkbox | text` has no
spelling for a list of rows -- and the worked example returned beside the
description is what shows its shape.

The key a calculator's own page shows is never one of those misses. Four
calculators sit on a correlation published in metric while facing the US user
in the units the trade works in -- dyno correction (in Hg / deg F over
mbar / deg C), the two flocculation G tiles (hp / gal / deg F over
W / m^3 / deg C), and speaker time alignment (deg F over deg C). Their computes
accept **either** family and convert internally, so the page's own numbers run
straight through the door, warning-free, to the answer the page shows. Send one
family or the other; where both are given, the US key wins.

`describe_calculator` names the answers as well as the inputs, and says which
of two key spaces it is using. Every input descriptor carries **`key`** --
the name to send in `run_calculator`'s `inputs` -- whichever route described it.
A tile whose renderer declares a field schema (`inputs_source: "renderer"`,
2,228 of them) also carries the field's label, kind, select options and min/max;
the 40 described from their compute signature instead carry `name` as a legacy
alias of `key` and no label. Until 2026-11-26 those 40 carried `name` ALONE, so
an agent reading the documented `key` -- as the published outputSchema tells it
to -- got `undefined` for 105 inputs and had no name to send. Where the extractor
could not resolve a field's control, the descriptor still carries the **caption
the calculator prints beside that field on its own page** (100 inputs, added the
same day): `concrete.length_ft` reads "Length (ft)", and -- the ones that cost a
caller the call -- a list input states its format, as in `motors` -> "Motors,
one per line as FLC,branch-device (A)". A caption is only ever looked up by a
key the compute signature already proves real; it never introduces a field. A calculator with a field schema reports its
**display lines** -- the rows a person reads down the page -- so `outputs_source`
is `renderer`, the keys are the renderer's own line ids, and `run_calculator`
fills each one's `display` with the formatted string the page shows ("24.0 in
(straight pull)"). The hand-written renderers have no schema and no format
closure, so for those the door reports the **caption the calculator prints above
each number**, keyed by the compute's own result key: `outputs_source` is
`captions`, `display` is null, and the key joins straight onto `result`. Either
way, a key is named only where the calculator is observed to produce it -- the
worked example's result for `describe_calculator`, the caller's own result for
`run_calculator` -- so the door never names an answer that is not there.
`check-both-doors.mjs` holds that. **2,335 of 2,335 calculators name their
answers.** The remaining 0 return them unlabelled.

That was 1,768 until 2026-09-02, and the 36 were a gap between the two doors
rather than a gap in the catalog: their captions are built by an expression a
static read cannot follow, so `describe_calculator` returned an **empty**
outputs list -- while those tiles' own static pages had been printing "Egc AWG",
"Zone", "Easting", "Area (ft²)" the whole time, from a humanizer that lived
inside the shell builder where only the page could reach it. It now lives at
`key-labels.js` and both doors use it.

**Only where a tile captions nothing.** Humanizing every uncaptioned key
everywhere was measured and rejected: it would have added 5,460 keys across
1,562 tiles, most of them intermediates the curated layers omit on purpose, and
reordered 146 tiles' existing answers. Measured after the change: **exactly 36
tiles' `describe` output differs, and no other tile's changed at all.**

A boolean answer is the one case where a captioned output carries a `display`.
The renderer states both words as literals (`flag ? "PASS" : "FAIL"`), so the
string for the state a result is in is verbatim what the page prints, not a
reconstruction. Numbers stay bare.

Captioned outputs carry no `unit`. A hand-written renderer's answer wrapping is
extracted as the prefix and suffix it literally is -- `"$"`, `" CFU/mL"`, but
also `"eta^2 = "` -- and calling that a unit would be a guess. `outputUnits(id)`
in `catalog.mjs` exposes them as what they are.

`answer_query` reads the `data/fields/` descriptors the website reads, which
exist for 2,303 calculators. For the other 32 it projects the descriptors from
`describe_calculator` instead, naming each input with the caption the
calculator itself prints. A field whose verified
example holds something a numeric extractor must not guess at -- a list, a
date, a coded token like `wingwall_30_75` -- is named but never filled. A field
the question leaves blank takes the calculator's own declared default where it
has one, exactly as a blank box on the page does (a slab's 10% waste, a 145 pcf
asphalt mix); a field with no default that the calculator cannot answer without
is named instead. So a question that covers only part of a calculator comes back
as `MISSING_INPUTS` naming what it still needs. A question that is only the
calculator's name carries no values and returns `NO_VALUES`, even where the name
holds a number. An `OK` answer also says what it did not read: `unread`
lists numbers from the question it could not place, and `defaulted` lists the
fields that took the page's default, so an agent can tell a value it gave from
one the calculator assumed.

It will not answer from a weak match, so a question has to corroborate the
calculator it reached: by carrying values, by naming it, or by matching a phrase
the catalog's own alias corpus already maps to it. Values corroborate when there
are two of them, or one beside a word of the calculator's name: a single value
proves a quantity was asked about, never the subject, and on its own it used to
answer "how many hot dogs for 50 people" from a floor-load calculator
(2026-12-12). That third form matters more
than it sounds -- the corpus exists precisely because people do not use the
name. Measured over a 300-term sample of it, questions refused as `NO_MATCH`
fall from 70 to 4, and 284 of the 300 now name the calculator and say what it
needs. Corroboration is checked against the top-ranked calculator only, so this
widens what counts as a match without widening what gets answered.

"Naming it" counts a tile's words of four characters or more, so one incidental
short word cannot corroborate a question. A plural name word is met by its
singular ("span" names Lumber Spans) unless the singular is a unit, since a unit
names a quantity rather than a subject. Three tiles have no such word at all
-- **Ohm's Law**, **CFM per Ton**, **Tip Out** -- and until 2026-09-01 that left
the test with nothing to check and returned false for every question, including
the tile's own name typed exactly: `answer_query("ohms law")` answered "No
calculator matched." while `search_calculators` ranked `ohms-law` first for the
same string. A name made only of short words now has to appear in the question
in full, matched at token boundaries so `output` does not answer for Tip Out --
stricter than the four-character rule, not looser. Swept over all 22,837 tile
names and curated alias phrases: three answers changed, all three from
`NO_MATCH` to the right calculator, and nothing regressed.

### What the extractor is not measured on

`scripts/measure-query-fill.mjs` reports **0 wrong values** across 2,046 tiles
(5,223 of 9,208 fields recovered), and that is true of the corpus it measures:
every number labelled, in field order, taken from each tile's own worked
example. It carries no distractors, so it cannot see the case where a question
holds more numbers than the tile has fields.

Reading the minus sign moved that corpus 5,211 -> 5,223 fields and 703 -> 707
tiles fully recovered, still at 0 wrong values, and left `measure-ranking.mjs`
byte-identical.

Destructuring the four opaque-object computes put three more tiles into the
field index (2,043 -> 2,046) and five more fields into this corpus
(9,203 -> 9,208). It recovered none of the five, which is the right outcome
rather than a regression: a state, a county and a commodity are **text**, and
this extractor reads numbers.

`answer_query` also refuses a value it read out of the question that the tile's
own field bounds reject. `run_calculator` keeps such a warning **advisory** and
answers anyway, which is right there -- the caller chose the value. Here nobody
chose it, so a number outside a declared min/max is the field reporting that the
extraction was wrong, and answering on it yields a confident result no caller
can tell is built on it. The curated phrase *"generator voltage dip 30 percent
limit"* is the case: `dip_factor` runs 0 to 1, the extractor handed it the 30
out of "30 percent", and the tile answered `OK` on a 3000% dip. It now returns
`MISSING_INPUTS` naming `dip_factor`, and says to send the value to
`run_calculator` directly if it was intended. Swept over all 2,189 curated terms
carrying a digit (218 of which answer `OK`, up from 100 as more questions fill
completely), that is still the only one it refuses; re-swept 2026-12-09.

**How far that reaches.** It fires only where a bound is *declared*, and **38
of the 2,289 calculators with numeric inputs declare none at all** --
`ohms-law` has four unbounded numeric fields. This paragraph read "1,165 of the
2,053 (56.7%)" until 2026-11-26, which was the state before the bounds campaign
and fourteen times the live figure, in the one passage whose whole job is to
tell a reader how much a clean sweep is worth. Both numbers are now pinned by
`scripts/check-readme-counts.mjs`, which recomputes them from the schema. On those tiles this guard,
`run_calculator`'s range warnings, and `scripts/measure-verdict-bounds.mjs` are
all silent, because there is no stated limit for a value to violate. That is a
gap in the *catalog's* declarations rather than in the door, and it is worth
knowing the size of before trusting a clean sweep: a tile that reports no
violation may simply have nothing to violate.

There is a second limit worth stating plainly: **a range warning cannot reach a
value inside a list input.** A list arrives as one field whose `attrs` are null,
so `validateNumbers` has no bound to compare an element against -- 75 tiles
bound more boxes on their page than the door holds bounded fields for, 327
boxes in all, nearly all of them list rows. The computes themselves are the only
check there, and they refuse 68 of 84 negated elements; the two that did not
were fixed on 2026-11-26 (a negative trip returned a negative mileage
deduction, a negative line section a negative refrigerant charge) and the
surface is now swept by `test/unit/sign-typo-guard.test.js`.

The **maximum** side of a declared bound is in better shape than the minimum
side was. Of 335 fields that declare a max, 326 refuse a value past it; the nine
that answer are listed by name in that same test with the reason each is
acceptable, so a tenth surfaces for review rather than joining them quietly.
Probing it found one real defect: `braking-distance`'s friction coefficient
divides, so an impossible value ran the dangerous way -- mu=3 against a declared
max of 1 returned a 34 ft braking distance where the answer is 144 ft. It now
refuses.

A curated alias is the other kind of address, and it was reachable only if the
ranker already agreed. `answer_query`'s rule for the alias corpus has always
been *"a human wrote that phrase against that tile; nothing here outranks it"* --
but it was implemented as a search over the ranked **top 3**, so it could only
rescue a target the ranker had already put there. Six of the ~22,500 curated
terms had their target ranked lower or absent, and the door answered `NO_MATCH`:
*no calculator matched*, about a phrase the catalog itself maps to one.
"how much can i build on my lot" does not put `floor-area-ratio` in the top ten.
An exact term is now resolved from the corpus itself, and all 22,534 reach their
tile. A term two tiles share states no preference, so the ranker still
arbitrates those.

The same correction applies to the form a reader actually types. A question is a
curated phrase plus the job's own numbers: *"how many joists"* is written against
`joist-count`, and *"how many joists for a 16 ft wide floor at 16 in on
center"* is that phrase with the floor in it. Containment was still searched over
the ranked top 3 only, so that question came back `NO_MATCH` with the mapped
calculator at rank 5 -- as did *"how many bricks for a 200 sq ft wall"*, while
*"concrete for a 10 by 12 slab 4 in thick"* answered as a minimum-thickness
deflection check. A contained phrase is now resolved from the corpus too: the
**longest** contained term wins, and only when it names one tile, so the most
specific thing a maintainer wrote decides and a tie leaves the ranker as arbiter.
Multi-word and matched at a token boundary -- a single curated word is a search
term, not a reader's phrasing of a job.

When a calculator **refuses** in its own words, the door passes that refusal
through and lists every empty box, rather than naming the fields the field index
measured as required in the tile's default mode. *"Paint for a 12 by 14 room"*
said it needed the Area -- the one box the room size deliberately replaces. It
now returns the calculator's own sentence, *"Enter the room length, width and
wall height, or the area"*, with `wall_height_ft` among the missing fields.

An **answer must read the question.** `OK` carries `unread`, the numbers the fill
could not place, and that disclosure was honest and useless: the agent got a
confident number with a footnote saying one of its own values had been ignored,
and no way to tell whether the footnote mattered. Measured 2026-11-23 by
phrasing every tile's worked example as a question, 106 of 1,625 answers left a
supplied number unread -- and **36 returned a number that disagreed with the
calculator's own worked example**. *"Household Clothes Dryer Demand Load (NEC
220.54), number of dryers 4, each dryer nameplate 4500 w"* answered 5,000 W for
one dryer instead of 20,000 W for four; a compound sales tax of 6.25% and 1.5%
came back as no tax at all; 7,920 tons of rock came back as 198; *"Solar Times
... date 2026-06-21"* answered for today.

The door now says what it could not read instead of answering around it. Three
things have to hold before it does, because a question carries words that are
not values:

| Set aside | Why |
| --- | --- |
| A digit in the calculator's own **name** | "NEC 250.122(F)", "4-20 mA", "Lee 1982" are how the reader addressed the tile |
| The numeric **value of a dropdown** the fill placed | "Phase 3", "AWG 10", "Horsepower 5" were read, under another spelling |
| A number whose **unit no empty box declares** | "for 3 people" is a household; "0.08 in per 100 ft" is a rate written against a label that declares no unit |

What is left is a value with nowhere it was read and a box it could have gone
in, so the answer was computed from a default instead. A box nothing could fill
counts as empty -- a date, or a list the field index marks unfillable -- which is
how the solar-times case was caught. With every box filled, a stray number is
chatter and the answer stands.

`scripts/measure-unread-answers.mjs` is the sweep, about four minutes, beside the
other `measure-*` harnesses. It also checks that a question opening with a
calculator's own name is never answered by a different calculator: 0 of 1,944,
and cheap to keep asking.

Most of those 106 were better served by **reading** the value than by refusing
it. Two fields whose labels share a word used to cancel each other out, so
*"Number of dryers 4"* filled nothing because "dryer" is also in "Each dryer
nameplate". Where no label is written exactly, `query-fill.js` now prefers the
one written WHOLE, with three guards the lenses forced: a word pointing at the
rival still refuses, a fragment of a hyphenated option is not a word the reader
wrote, and a half-written label names nothing.

Three more rules followed from the same two lenses, each one aimed at a shape
that had been recovering nothing at all:

| The shape | The rule |
| --- | --- |
| "Line A voltage, Line B voltage, Line C voltage" -- labels differing by one letter, which the term floor drops | The whole label, written as a contiguous phrase, names its field outright (two words at least, so "principal" does not claim the short field) |
| "Span 1", "Span 2", "Span 3" -- one name and a counter | Indexed siblings take their values in the order written, but only when the question accounts for every one of them |
| `8.5663516e-8` -- the number pattern stops at the "e" | Scientific notation is written out in the query rewrites, before the scanner |

Field recovery went from **8,751 to 10,455 of 10,684** (82.0% to 97.9%), tiles
with every value recovered from 1,513 to 2,102, and the door's own answers from
1,625 to 2,088 -- with 0 wrong in all five phrasings the gate measures. The refusal above is
what remains for the values nothing can read: a date, a list, a rate whose label
declares no unit.

A **partial** sibling list resists positional filling and was measured, not
reasoned about. Allowing it -- bailing only when some other value also named a
sibling -- cost six fields and introduced one wrong value, so the exact-count
rule stands.

`scripts/measure-alias-door.mjs` sweeps the whole corpus through the door, about
six minutes; it sits with the other `measure-*` harnesses rather than in the
lint chain. The six regressions and a deterministic slice are standing tests.

An **id is an address, not a phrasing**: it is the one string the catalog
guarantees is unique, and the one an agent holds after `search_calculators`.
`describe_calculator` and `run_calculator` honour it exactly; `answer_query`
used to resolve it by ranking, like any other prose. Measured 2026-09-09, 21
tiles named a *different* tile when handed their own id -- and `backflow-sizing`,
a sizing screen, came back `status: OK` carrying the `backflow` **reference
table**, because "sizing" is a noise word and what remained matched the
reference tile's name exactly. A literal id now resolves to its tile ahead of
every other kind of evidence, and counts as its own corroboration. All 2,335
answer to their own id, and none to another's.

Literal only: `backflow sizing` with a space is a human phrasing and genuinely
ambiguous, and one tile's published name is another tile's id (`affinity-laws`
is named "Fan Affinity Laws"). Spaced queries are still decided by ranking.

What the corpus cannot see, a standing test now does: **no tile answers a
question that is only its own name.** A tile's name is what an agent sends when
it has just read the catalog, and it carries no values, so `OK` is the wrong
status for all 2,315 tiles that take inputs. One did. `awg-wire-geometry` is
named "AWG Conductor Geometry (Diameter, Circular Mils, mm^2)", and the
extractor read the exponent in `mm^2` as a quantity and returned the geometry of
**AWG 2**. An exponent is part of a unit; it is no longer read as a value, and
the curated alias `5wL^4/384EI concrete` no longer offers `4/384` as the
fraction 0.010417 either.

Five of five hand-written trade questions do bind a value the query text rules
out. `wire size for a 50 amp circuit 90 feet away` puts **90 into the
conductor's insulation temperature rating**, where 90 C is a real value and an
agent has nothing to notice. `how many studs for a 40 ft wall 16 on center`
puts **480 inches into a stud-depth field**, the wall length converted. Every
one has the same shape: a number carrying a unit is converted into a field of
the same *dimension* but a different *meaning* -- feet and inches share a
dimension, a wall and a stud do not share a meaning.

`npm run audit:free-text-fill` measures it against
`test/fixtures/free-text-queries.json`, and `test/unit/free-text-fill.test.js`
pins the count both ways: it cannot rise, and it cannot fall without the
constant being lowered to match, so the number always says what the door does.

**Five to two.** Three of the five are fixed.

The nominal-lumber rewrite read every `AxB` in the language as a stick of
wood. `20x30 slab 4 inches thick` became "nominal width 20 in nominal depth 30
in slab 4 inches thick", which handed the 20 an inch the reader never wrote --
and an invented inch beats a real one, so the 20 took Slab thickness and the
four inches went unused. The rewrite is now bounded to 12, the largest nominal
dimension lumber is sold in: a slab, a room and a floor are written in feet,
and only the lumber is in inches. `2x6`, `2x10` and `4x4` still rewrite;
catalog-wide recovery is unchanged.

A name beside a number is evidence; a unit *on* the number is stronger, and
the name-then-value phase weighed only the first. `310 lb worker and 6 ft free
fall` put the 6 into Workers attached -- a count -- because "worker" sat in
front of it, on a tile carrying a Free fall distance measured in feet. A
unit-bearing quantity may no longer name a unitless field while some other
unfilled field is measured in a unit it fits. Catalog-wide recovery **rose**,
4,154 -> 4,349 of 7,184 fields, because a number that used to be captured by
the wrong field now reaches the right one and leaves the count free for the
number that belongs to it. On that particular tile -- two fields in feet,
three in pounds -- neither number can be placed unambiguously once the wrong
binding is gone, so the door now answers `NO_MATCH` where it used to hand back
a pointer carrying a wrong value. That is this module's governing rule
working, not an accident: a wrong prefill is worse than no prefill.

And the insulation-rating case is fixed. A unit-bearing number
may fill a numeric dropdown -- a bare one may not, since the unit is the
corroboration -- but the phase never asked *which* unit, so any unit at all
let a value through that matched an option. It now also requires the tile to
measure *something* in that dimension: `pipe-volume` has a Length in feet, so
a pipe size in inches is still a length among lengths and the case the phase
was written for keeps filling, while `wire-ampacity` measures amps, degrees
and counts and has no home for a distance. Same dimension, not same unit --
narrowing it to the unit would have broken `pipe-volume`, whose size dropdown
declares no unit in its label at all. Recovery across all 2,303 tiles is
unchanged by that one.

The two that remain are not fixed, and both are traced rather than mysterious.
`how many studs for a 40 ft wall 16 on center` puts 480 inches into a
stud-depth field: `assembly-r-value` carries exactly one field with a unit, so
the unit-agreement phase converts the wall length into it unopposed. `how many
4x8 sheets` sits inside the lumber bound, and a 4x8 is a plausible timber as
well as a sheet, so separating them needs the word beside the number.

Two attempts are on record as **not taken**, so the next one does not spend
them again. Requiring label support for a same-family conversion does not
separate the stud case -- the reader did write "studs", just about a different
number. Dropping same-family conversion altogether takes the count from 2 to 1
and leaves the recovery harness completely unchanged, which reads as free and
is not: that harness is built from worked examples, so every number in it
carries the field's own unit and no conversion is ever exercised. It cannot see
what removing it would cost, which is a reader writing 3 ft into a field
measured in inches.

## Run it

```sh
node /absolute/path/to/roughlogic.com/mcp/server.mjs
```

That's the whole server. It speaks newline-delimited JSON-RPC 2.0 on
stdin/stdout (MCP stdio transport); logs go to stderr.

## Wire it into a client

Point any MCP client at the script with `node`. Use an **absolute path** — the
client launches the server from its own working directory.

### Claude Code

```sh
claude mcp add roughlogic -- node /absolute/path/to/roughlogic.com/mcp/server.mjs
```

### Claude Desktop / Cursor (`claude_desktop_config.json`, `mcp.json`, etc.)

```json
{
  "mcpServers": {
    "roughlogic": {
      "command": "node",
      "args": ["/absolute/path/to/roughlogic.com/mcp/server.mjs"]
    }
  }
}
```

Restart the client; the five tools appear under the `roughlogic` server.

## Sharing it

Because it's all local, anyone can use it by cloning this repo and pointing
their MCP client at `mcp/server.mjs` as above. There's a `bin` entry too, so
`npx roughlogic-mcp` works from a checkout (`npm link` first, or run
`node mcp/server.mjs` directly).

**From a checkout, and only from a checkout.** `catalog.mjs` imports
`../search-discovery.js`, `../limitation-banner.js`, `../scripts/` and
`../test/fixtures/`, then lazy-imports the `calc-*.js` modules -- reading the
repo it sits in is exactly what stops the agent surface drifting from the site.
So `mcp/package.json` is `"private": true`: a published tarball would install
and then fail on its first import. It carried a `files` list naming three files
until 2026-09-02, which described precisely that broken publish, and a version
of its own that had fallen 226 releases behind the one the server reports in
`serverInfo`. `check-readme-counts` now holds all three.

## Quick smoke test

```sh
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"run_calculator","arguments":{"id":"ohms-law","inputs":{"V":120,"I":10,"R":null,"P":null}}}}' \
  | node mcp/server.mjs
```

Expect `R: 12` and `P: 1200` in the second response.
