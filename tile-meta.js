// v10 Phase B.2 per-tile meta object (spec-v10.md §4.2).
//
// v10 Phase E.4 (spec-v10.md §7.4) extends each entry with an
// `a11y_verified_on` ISO date. The check-tile-meta.mjs lint warns
// (does not fail) when the verification is more than 180 days old;
// the contributor reruns axe-core and bumps the date.
//
// Per spec-v10 §4.2 each entry carries:
//   id                   string  - tile id (matches TOOLS[].id)
//   group                string  - group letter (matches TOOLS[].group)
//   simplified           bool    - simplified-screening tool that
//                                  renders the limitation banner
//                                  (drives v10 §B.3 wiring).
//   requires_field_meter bool    - the answer needs an actual meter
//                                  reading rather than a calculation.
//   a11y_verified_on     date    - ISO date of last axe-core sweep.
//
// The full TOOLS-derived id+group list lives in `_TILES` below; the
// per-tile flags live in the small set tables above the loop. A future
// tile's meta is one new id/group row in `_TILES` plus, optionally, a
// SIMPLIFIED / FIELD_METER entry.

// Last full sweep: 2026-11-07, test/integration/a11y.test.js, 2,376 routes passed (wcag2a, wcag2aa, wcag22aa).
const A11Y = "2026-11-07";

// Tiles that render the spec-v10 §B.3 limitation banner above the
// inputs. Every entry here MUST have canonical copy in
// limitation-banner.js (the lint enforces this).
const SIMPLIFIED = new Set([
  "manual-j-cooling",
  "manual-j-heating",
  "outdoor-air-mix",
  "outdoor-air-ventilation",
  "service-load",
  "septic-drainfield",
  "stair-stringer",
  "slope-avalanche",
  "arc-flash-screen",
  "sous-vide-pasteurization",
  // v12 Group V (EMS / Pre-hospital): every tile carries the
  // medical-director-governs limitation banner per spec-v12 §6.
  // v12 Group U (Veterinary): every tile carries the veterinarian-
  // governs limitation banner per spec-v12 §5.
]);

// Tiles whose answer is the meter reading, not the calculation. The
// calculator is a sanity envelope; the field instrument is the verdict.
const FIELD_METER = new Set([
  "refrigerant-pt",
  "superheat-subcool",
  "refrigerant-charging",
  "hos-math",
  "cooling-curve",
  "duct-leakage",
  "drying-goal",
  "drying-times",
  "hydrant-flow",
  "smoke-reading",
]);

// Every tile id + its group. Source of truth: TOOLS in app.js.
// Lint check-tile-meta.mjs verifies this stays in sync.
const _TILES = [
  ["final-grade-needed", "Y"],
  ["category-weighted-grade", "Y"],
  ["two-sample-t-test", "Y"], ["paired-t-test", "Y"], ["one-sample-t-test", "Y"], ["one-way-anova", "Y"], ["chi-square-independence", "Y"], ["spearman-rank-correlation", "Y"], ["two-proportion-z-test", "Y"],
  ["gross-rent-multiplier", "X"],
  ["pmi-cancellation-date", "X"],
  ["seller-net-sheet", "X"],
  ["debt-yield", "X"], ["break-even-occupancy", "X"], ["max-offer-70-rule", "X"],
  ["fix-flip-profit", "X"], ["brrrr-refi", "X"], ["rental-total-return", "X"],
  // spec-v526 net effective rent (lease concessions)
  ["net-effective-rent", "X"], ["required-face-rent", "X"],
  // spec-v527 rentable/usable load factor (BOMA)
  ["commercial-load-factor", "X"],
  // spec-v528 blended mortgage rate (two loans)
  ["blended-mortgage-rate", "X"],
  ["primer-tm", "T"],
  ["cfu-plate-count", "T"],
  ["molarity-from-stock", "T"],
  ["nucleic-acid-a260", "T"],
  ["ligation-molar-ratio", "T"],
  ["doubling-time", "T"],
  ["growth-projected-count", "T"],
  ["michaelis-menten", "T"], ["substrate-for-velocity", "T"],
  ["declining-balance-depreciation", "R"],
  ["sum-of-years-digits-depreciation", "R"], ["future-value-of-annuity", "R"], ["effective-annual-rate", "R"], ["compound-interest", "R"],
  ["markup-vs-margin", "R"],
  ["employer-payroll-tax", "R"],
  ["labor-burden-rate", "R"], ["equipment-hourly-rate", "R"], ["overhead-recovery-rate", "R"], ["labor-hours-estimate", "R"],
  ["wip-percent-complete", "R"], ["change-order-markup", "R"], ["retainage-tracker", "R"],
  ["surety-bond-premium", "R"], ["workers-comp-emr-premium", "R"], ["prevailing-wage-fringe", "R"],
  // spec-v529 economic order quantity (Wilson EOQ)
  ["eoq-order-quantity", "R"],
  // spec-v530 reorder point and safety stock (service-level model)
  ["reorder-point", "R"],
  // spec-v531 units-of-production depreciation
  ["units-of-production-depr", "R"],
  ["search-probability", "P"],
  ["brine-cure", "O"], ["bakers-percentage", "O"], ["dough-water-temperature", "O"],
  ["power-distro", "N"],
  ["weir-flow", "M"], ["cipolletti-weir", "M"], ["sluice-gate-flow", "M"], ["broad-crested-weir", "M"], ["weir-head-from-flow", "M"],
  ["langelier-index", "M"],
  ["chemical-feed-pump", "M"],
  ["clarifier-surface-loading", "M"], ["clarifier-area-for-loading", "M"], ["bod-tss-loading-removal", "M"], ["design-flow-peaking", "M"], ["tds-from-conductivity", "M"], ["conductivity-from-tds", "M"],
  ["digester-vs-loading", "M"],
  ["va-alkalinity-ratio", "M"],
  ["digester-gas-production", "M"],
  ["flocculation-g-value", "M"],
  ["tapered-flocculation-g", "M"],
  ["flocculator-paddle-power", "M"],
  ["chlorine-cylinder-withdrawal", "M"],
  ["growing-degree-days", "L"],
  ["pearson-square-ration", "L"],
  ["livestock-water-requirement", "L"],
  ["mulch-topsoil-volume", "L"], ["grain-drying-energy", "L"], ["manure-nutrient-application", "L"],
  ["center-pivot-runtime", "L"],
  ["pivot-application-rate", "L"],
  ["pivot-timer-depth", "L"],
  ["grain-aeration-airflow", "L"],
  ["manure-storage-volume", "L"],
  ["manure-cover-savings", "L"],
  ["two-stroke-mix", "L"], ["two-stroke-mix-ratio-check", "L"],
  ["hp-from-torque", "K"],
  ["volumetric-efficiency", "K"],
  ["gear-mph-rpm", "K"],
  ["cutting-speed-rpm", "K"], ["thread-single-depth", "K"], ["acme-thread-depth", "K"], ["stub-acme-thread-depth", "K"],
  ["cutting-diameter-for-rpm", "K"],
  ["drill-point-depth", "K"],
  ["drill-point-angle-from-length", "K"],
  ["cost-per-mile", "J"],
  ["deadhead-percent", "J"],
  ["axle-load-distribution", "J"], ["static-rollover-threshold", "J"], ["truck-startability", "J"], ["hydroplaning-speed", "J"],
  // spec-v1377..v1385: the 2026-08-26 trade-expansion Group J band.
  ["tiedown-count", "J"],
  ["kingpin-to-axle", "J"],
  ["safe-descent-speed", "J"],
  ["air-brake-pushrod-stroke", "J"],
  ["oversize-permit-screen", "J"],
  ["hazmat-placard-threshold", "J"],
  ["idle-fuel-cost", "J"],
  ["flatbed-tarp-size", "J"],
  ["deck-point-load-dunnage", "J"],
  ["detention-demurrage-billing", "J"], ["driver-pay-cpm-vs-percentage", "J"], ["invoice-factoring-cost", "J"],
  // spec-v486 trailer tongue weight and sway check (Group J)
  ["trailer-tongue-weight", "J"], ["tow-payload-check", "J"], ["lease-vs-buy", "G"], ["tiedown-wll", "J"], ["room-volume", "G"], ["cylinder-volume", "G"], ["percent-of", "G"],
  // spec-v508 diesel exhaust fluid (DEF) consumption and range
  ["def-consumption", "J"],
  ["elevation-pressure-loss", "F"],
  ["water-supply-duration", "F"],
  ["point-load-bearing", "E"],
  ["column-buckling-wood", "E"],
  ["beam-reactions", "E"], ["liquid-weight", "E"], ["gypsum-board-weight", "E"], ["concrete-weight", "E"], ["wood-panel-weight", "E"], ["cmu-block-weight", "E"], ["brick-weight", "E"], ["stone-slab-weight", "E"], ["joist-count", "E"],
  ["grains-removed", "D"],
  ["evaporation-load", "D"],
  ["economizer-savings-hours", "C"],
  ["pipe-heat-loss-radial", "C"],
  ["bare-pipe-heat-loss", "C"],
  ["insulation-thickness-for-heat-loss", "C"],
  ["fan-motor-bhp", "C"], ["fan-motor-max-airflow", "C"],
  ["thermal-expansion-volume", "B"],
  ["vent-sizing-stack", "B"],
  ["gas-pipe-pressure-drop", "B"], ["gas-pipe-max-flow", "B"],
  ["ohms-law", "A"], ["wire-ampacity", "A"], ["voltage-drop", "A"], ["mwbc-voltage-drop", "A"], ["egc-parallel-raceways", "A"],
  ["awg-wire-geometry", "A"],
  ["conduit-fill", "A"], ["box-fill", "A"], ["breaker-sizing", "A"],
  ["motor-fla", "A"], ["transformer-sizing", "A"], ["three-phase", "A"],
  ["copper-resistance", "A"], ["egc-sizing", "A"], ["service-load", "A"],
  ["generator-sizing", "A"], ["pv-string-sizing", "A"], ["battery-runtime", "A"], ["dc-shunt-sizing", "A"],
  ["voltage-imbalance", "A"], ["gfci-afci-reference", "A"], ["lighting-density", "A"], ["recessed-light-layout", "A"],
  ["pulling-tension", "A"], ["cable-reel-capacity", "A"], ["wire-pulling-lubricant", "A"], ["branch-circuit-wire-footage", "A"], ["microinverter-branch-count", "A"], ["welder-arc-circuit-conductor", "A"], ["welder-resistance-circuit-conductor", "A"], ["battery-inverter-dc-conductor", "A"], ["pv-ac-output-circuit", "A"], ["soil-resistivity-wenner", "A"], ["cable-bend-radius", "A"], ["pf-correction", "A"],
  ["phase-balance", "A"], ["multi-load-vd", "A"], ["lv-dc-drop", "A"],
  ["poe-budget", "A"], ["transformer-kva-sizing", "A"], ["short-circuit-pp", "A"],
  ["generator-motor-starting", "A"], ["service-load-standard", "A"], ["panel-rebalance", "A"],
  ["arc-flash-screen", "A"], ["motor-branch-from-nameplate", "A"],
  ["grounding-electrode", "A"],
  ["pv-interconnection-busbar", "A"], ["off-grid-battery", "A"],
  ["voltage-drop-reactance", "A"], ["power-triangle", "A"], ["ev-charger-load", "A"],
  // spec-v488 EV charge time, AC Level 2 (Group A, calc-solar.js)
  ["ev-charge-time", "A"], ["ev-range-per-hour", "A"], ["battery-series-parallel", "A"], ["bifacial-pv-gain", "A"],
  // spec-v489 EV charge cost at the meter (Group A, calc-solar.js)
  ["ev-charge-cost", "A"],
  // spec-v492 EV DC fast-charge time with CC-CV taper (Group A, calc-solar.js)
  ["ev-dcfc-time", "A"],
  ["solar-egc-690-45", "A"],
  ["ambient-ampacity-adjust", "A"], ["service-load-optional", "A"],
  ["lux-to-footcandle", "A"],
  ["parallel-conductor-derate", "A"], ["neutral-current-3ph", "A"], ["motor-vd-starting", "A"],
  ["outdoor-air-ventilation", "C"], ["hood-exhaust", "C"],
  ["shr-latent", "C"],

  ["pipe-sizing", "B"], ["pex-homerun-takeoff", "B"], ["friction-loss", "B"], ["pipe-volume", "B"],
  ["pump-sizing", "B"], ["static-pressure-piping", "B"], ["gas-pipe-sizing", "B"],
  ["slope", "B"], ["pressure-conversion", "B"], ["backflow", "B"],
  ["water-hammer-arrestor", "B"], ["recirc-pump-head", "B"], ["septic-tank", "B"],
  ["recirc-loop-sizing", "B"],
  ["trap-arm", "B"], ["pipe-expansion", "B"], ["tankless-gpm", "B"],
  ["gas-leak-rate", "B"], ["gas-leak-hole-diameter", "B"], ["stormwater-rational", "B"], ["stormwater-max-drainage-area", "B"], ["manning-slope", "B"], ["manning-pipe-capacity", "B"],
  // spec-v1011 circular-pipe partial-flow depth
  ["pipe-partial-flow-depth", "B"], ["tr55-time-of-concentration", "B"], ["curve-number-runoff", "B"], ["composite-curve-number", "B"], ["tr55-graphical-peak-discharge", "B"], ["tr55-detention-storage", "B"], ["culvert-inlet-control", "B"], ["box-culvert-inlet-control", "B"], ["culvert-outlet-control", "B"], ["box-culvert-outlet-control", "B"], ["culvert-headwater", "B"], ["box-culvert-headwater", "B"],
  ["drainage-invert", "B"],
  ["hydrostatic-test", "B"], ["grease-trap", "B"], ["grease-interceptor-flow-capacity", "B"], ["glycol-mix", "B"], ["hydronic-system-volume", "B"],
  ["expansion-tank", "B"], ["backflow-loss", "B"], ["water-hammer-surge", "B"],
  ["pump-operating-point", "B"], ["septic-drainfield", "B"], ["septic-drainfield-capacity", "B"], ["pipe-expansion-loop", "B"],
  ["water-heater-recovery", "B"], ["household-water-use", "B"], ["shower-hot-water-time", "B"], ["faucet-drip-waste", "B"], ["aquarium-volume", "M"], ["pond-liner-size", "M"], ["water-heater-input", "B"], ["solar-thermal-collector", "B"], ["wh-expansion-tank", "B"],
  ["sanitary-dfu", "B"], ["trap-primer", "B"], ["backflow-sizing", "B"],
  ["cross-connection-air-gap", "B"], ["hydronic-fill-pressure", "B"], ["solder-joint-quantity", "B"], ["pipe-insulation-takeoff", "B"], ["heat-trace-sizing", "B"], ["pipe-purge-volume", "B"],
  ["septic-dose-tank", "B"], ["septic-pumpout-interval", "B"], ["septic-tank-for-interval", "B"], ["septic-lpp-orifice", "B"], ["septic-lpp-squirt-head", "B"], ["leach-field-aggregate", "B"],

  ["manual-j-cooling", "C"], ["manual-j-heating", "C"], ["duct-sizing", "C"],
  ["static-pressure-hvac", "C"], ["refrigerant-pt", "C"], ["superheat-subcool", "C"],
  ["seer-eer", "C"], ["balance-point", "C"], ["shr", "C"],
  ["cfm-per-ton", "C"], ["combustion-air", "C"], ["combustion-air-max-input", "C"], ["compare-refrigerants", "C"],
  ["refrigerant-charge", "C"], ["refrigerant-lineset-charge-adjust", "C"], ["approach-delta-t", "C"], ["outdoor-air-mix", "C"],
  ["equivalent-length", "C"], ["wet-bulb-psychrometer", "C"], ["insulation-thickness", "C"], ["pipe-insulation-for-condensation", "C"], ["economic-insulation-thickness", "C"],
  ["evaporative-cooling", "C"], ["evaporative-cooler-effectiveness", "C"], ["indirect-evaporative-cooling", "C"], ["affinity-laws", "C"], ["belt-pulley", "C"],
  ["air-receiver", "C"], ["geothermal-loop", "C"], ["baseboard-output", "C"], ["baseboard-length-for-load", "C"],
  ["npsh-a", "C"], ["duct-leakage", "C"], ["duct-friction-static", "C"],
  ["duct-leakage-cfm25", "C"],
  ["excess-air-o2", "C"],
  ["co-air-free", "C"],
  ["draft-hood-dilution", "C"],
  ["chimney-draft", "C"], ["chimney-height-for-draft", "C"],
  ["flue-gas-combustion-eff", "C"],
  ["combustion-lambda", "C"], ["oil-burner-firing-rate", "C"], ["flue-gas-dew-point", "C"], ["condensing-flue-condensate", "C"],
  ["refrigerant-charging", "C"], ["cooling-tower", "C"], ["insulation-heat-loss", "C"],
  ["chiller-tons", "C"], ["hx-lmtd-ntu", "C"], ["air-changes-hour", "C"],
  ["boiler-pipe-sizing", "C"], ["compressor-short-cycle", "C"],
  ["humidifier-capacity", "C"], ["filter-pressure-drop", "C"],
  // spec-v227..v229 cooling-load-components batch
  ["window-solar-heat-gain", "C"],
  // spec-v1012 overhang shading by the profile-angle method
  ["window-overhang-shade", "C"], ["internal-heat-gains", "C"], ["envelope-conduction-load", "C"],
  ["manual-d-friction-rate", "C"], ["coil-face-velocity", "C"], ["coil-face-area", "C"], ["vav-box-airflow", "C"],
  ["erv-total-enthalpy-recovery", "C"], ["radiant-floor-output", "C"], ["economizer-enthalpy-changeover", "C"],
  // spec-v478 hydronic snowmelt sizing
  ["snowmelt-load", "C"],
  ["duct-velocity-pressure", "C"], ["round-duct-airflow", "C"], ["refrigerant-velocity", "C"], ["refrigerant-line-size", "C"],

  ["psychrometric", "D"], ["drying-goal", "D"], ["dehumidifier", "D"],
  ["air-movers", "D"], ["water-classes", "D"], ["drying-times", "D"],
  ["mold", "D"], ["ppe", "D"], ["mold-remediation-level", "D"], ["mold-conditions", "D"],
  ["antimicrobial-dilution", "D"], ["air-sample-volume", "D"],
  ["moisture-dry-goal", "D"], ["flood-cut-quantity", "D"], ["standing-water", "D"],
  ["nam-sizing", "D"], ["hepa-filter-life", "D"], ["thermal-delta-t", "D"],
  ["containment-air-balance", "D"], ["chamber-turnover", "D"],
  ["drying-log", "D"], ["equipment-power-draw", "D"],

  ["stairs", "E"], ["roof-pitch", "E"], ["rafter", "E"],
  ["square-footage", "E"], ["board-footage", "E"], ["concrete", "E"], ["shotcrete-rebound-quantity", "E"],
  ["rebar", "E"], ["lumber-spans", "E"], ["fastener-pullout", "E"],
  ["beam-loading", "E"], ["material-quantity", "E"], ["stair-stringer", "E"],
  ["joist-deflection", "E"], ["footing-area", "E"], ["tile-count", "E"],
  ["paint-coverage", "E"], ["excavation", "E"], ["masonry-count", "E"],
  ["wind-pressure", "E"], ["wind-speed-from-velocity-pressure", "E"], ["snow-load", "E"], ["anchor-embedment", "E"],
  ["corner-bead-takeoff", "E"], ["drywall", "E"], ["roofing-squares", "E"], ["asphalt-tonnage", "E"], ["asphalt-paving-speed", "E"], ["asphalt-tack-coat-quantity", "E"], ["chip-seal-mcleod", "E"],
  ["aggregate", "E"], ["stockpile-volume", "E"], ["mortar-mix", "E"], ["concrete-mix-design", "E"],
  ["bolt-torque", "E"], ["bend-allowance", "E"], ["speeds-feeds", "E"],
  ["intermittent-fillet-weld", "E"], ["multi-bend-flat-pattern", "E"],
  ["weld-usage", "E"], ["demo-debris", "E"], ["formwork-pressure", "E"], ["concrete-pour-rate", "E"],
  ["residential-framing", "E"], ["stair-stringer-layout", "E"],
  ["hip-valley-rafter", "E"], ["rebar-schedule", "E"], ["welded-wire-mesh", "E"], ["plywood-span", "E"],
  ["helical-pile", "E"], ["helical-pile-torque", "E"], ["crane-lift-quick", "E"],
  ["excavation-bench-plan", "E"],
  ["header-sizing", "E"], ["stud-notch-bore-limit", "E"], ["joist-notch-bore-limit", "E"], ["joist-cantilever-check", "E"], ["deck-beam-post", "E"],

  ["fire-friction", "F"], ["pdp", "F"], ["hydrant-flow", "F"],
  ["required-fire-flow", "F"], ["master-stream", "F"], ["aerial-ladder", "F"],
  ["foam", "F"], ["foam-max-coverage-area", "F"], ["smoke-reading", "F"], ["reverse-lay-friction", "F"],
  ["sprinkler-density", "F"], ["standpipe-friction", "F"], ["ladder-pipe-reach", "F"],
  ["braking-distance", "F"], ["confined-space-purge", "F"], ["rope-ma", "F"],
  ["sling-angle", "F"], ["iso-nff", "F"],
  ["search-track-spacing", "P"],
  ["sweat-rate-hydration", "P"],
  ["searcher-hours", "P"],
  ["sweep-width-correction", "P"],
  ["scba-cylinder-time", "F"], ["nfpa-1142-water-supply", "F"],
  ["confined-space-vent", "F"],
  ["standpipe-pdp", "F"], ["smoke-ejector-cfm", "F"],
  ["fire-stream-reaction", "F"], ["sprinkler-k-factor", "F"],

  ["unit-converter", "G"], ["material-cost", "G"], ["markup", "G"],
  ["time-and-materials", "G"], ["sales-tax", "G"], ["tip-out", "G"],
  ["loan-payment", "G"], ["upgrade-roi", "G"], ["solar-payback", "A"], ["mileage-cost", "G"], ["trip-time-speed", "G"],
  ["overtime", "G"], ["hourly-to-salary", "G"], ["debt-payoff-time", "G"], ["hose-fill-time", "G"], ["epoxy-pour-volume", "G"], ["fuel-economy-fillup", "G"], ["per-diem", "G"], ["geometry", "G"],
  ["dilution", "G"], ["slope-from-level", "G"], ["haversine", "G"],
  ["trench-slope", "G"], ["niosh-lifting", "G"], ["heat-stress", "G"],
  ["wind-chill", "G"], ["wind-chill-wind-speed", "G"], ["ladder-angle", "G"], ["extension-ladder-overlap", "G"], ["portable-ladder-setup", "G"], ["swing-fall-geometry", "G"], ["pulley-ma-gen", "G"],
  ["ramp-slope", "G"], ["rainwater-yield", "G"], ["rainwater-catchment-area", "G"], ["timesheet", "G"],
  ["fall-protection-clearance", "G"], ["vehicle-load", "G"], ["noise-dose", "G"], ["hearing-protector-nrr", "G"], ["silica-table-1", "G"], ["lifeline-tension", "G"],
  ["pump-tdh", "G"], ["hydraulic-cylinder", "G"], ["vbelt-drive", "G"], ["belt-center-distance", "G"], ["belt-hp-transmitted", "G"], ["gear-cascade", "G"],

  ["color-codes", "H"], ["knot-reference", "H"], ["inspection-checklist", "H"],
  ["emergency-contacts", "H"], ["tool-maintenance", "H"], ["hand-signals", "H"],
  ["osha-top10", "H"], ["loto-steps", "H"], ["defensible-space", "H"],
  ["storm-shelter", "H"], ["triage-quickread", "H"], ["irs-form-index", "H"],
  ["sales-tax-nexus", "H"], ["osha-recordkeeping", "H"], ["lab-safety-quickread", "H"],

  ["dim-weight", "J"], ["freight-density", "J"], ["pallet-loadout", "J"],
  ["hos-math", "J"], ["bridge-formula", "J"], ["bridge-formula-min-spacing", "J"], ["reefer-burn", "J"],
  ["incoterm-decoder", "J"], ["stopping-sight-distance", "J"], ["ssd-design-speed", "J"], ["truck-off-tracking", "J"], ["truck-swept-path-width", "J"],

  ["prop-slip", "K"], ["displacement-cr", "K"], ["dynamic-compression-ratio", "K"], ["chamber-cc-for-cr", "K"],
  ["bolt-stretch", "K"], ["driveshaft-crit", "K"], ["driveshaft-max-length", "K"], ["fuel-range", "K"], ["ujoint-operating-angle", "K"],
  ["tire-gearing", "K"], ["brake-pad-life", "K"],
  ["valve-flow-coefficient", "K"],

  ["gpa-rate", "L"], ["timber-cruise", "L"], ["seed-rate", "L"],
  ["drawbar-power", "L"], ["drawbar-pull", "L"], ["tractor-ballast", "L"], ["anhydrous-ammonia-rate", "L"], ["irrigation-uniformity", "L"], ["bulk-density", "L"],
  ["crop-yield", "L"], ["thi-livestock", "L"], ["sprayer-calibration", "L"],
  ["irrigation-requirement", "L"], ["mad-irrigation-trigger", "L"], ["fertigation-injection-rate", "L"], ["cattle-heart-girth-weight", "L"], ["corn-yield-estimate", "L"], ["dressing-percentage", "L"], ["cattle-stocking-rate", "L"], ["reference-et0", "L"],
  ["grain-bin-capacity", "L"], ["grain-bin-height-for-capacity", "L"], ["bunker-silo-capacity", "L"], ["feed-conversion-ratio", "L"], ["npk-blend", "L"], ["tank-mix", "L"],
  ["grain-shrink-moisture", "L"], ["livestock-dry-matter-intake", "L"], ["manure-application-rate", "L"],

  ["pounds-formula", "M"], ["filter-loading", "M"], ["filter-area-for-loading", "M"], ["detention-time", "M"], ["detention-basin-volume", "M"], ["ro-recovery-concentration", "M"], ["iron-manganese-chlorine-dose", "M"], ["cistern-storage-days", "M"],
  ["lab-dilution", "M"], ["pump-eff-w2w", "M"], ["srt-fm-ratio", "M"],
  ["coagulant-dose", "M"], ["svi-sludge-index", "M"],
  ["disinfection-ct", "M"],
  ["pool-turnover", "M"], ["well-drawdown", "M"], ["well-max-yield", "M"],
  ["cooling-water-makeup", "M"], ["chlorine-decay", "M"], ["chlorine-decay-constant", "M"],

  ["truss-capacity", "N"], ["time-alignment", "N"], ["dmx-planner", "N"],
  ["neutral-imbalance", "N"], ["spl-distance", "N"], ["acoustic-gain-pag-nag", "N"], ["spl-distance-for-level", "N"], ["rigging-check", "N"],
  // spec-v1364..v1376: the 2026-08-26 trade-expansion Group N band.
  ["line-array-splay", "N"],
  ["delay-tower-alignment", "N"],
  ["cardioid-sub-array", "N"],
  ["driver-spacing-lobing", "N"],
  ["wireless-intermod", "N"],
  ["rf-antenna-cable-loss", "N"],
  ["chain-hoist-lift-time", "N"],
  ["gobo-image-size", "N"],
  ["mired-gel-shift", "N"],
  ["haze-machine-sizing", "N"],
  ["stage-deck-live-load", "N"],
  ["video-wall-data-rate", "N"],
  ["outdoor-stage-wind", "N"],
  ["spl-atmospheric", "N"],

  ["recipe-scale", "O"], ["yield-ep", "O"], ["as-purchased-quantity", "O"], ["cooling-curve", "O"],
  ["plate-cost", "O"], ["pan-conversion", "O"], ["sous-vide-pasteurization", "O"],
  // spec-v1350..v1363: the 2026-08-26 trade-expansion Group O band.
  ["ice-machine-sizing", "O"],
  ["warewasher-hot-water", "O"],
  ["freezing-time-plank", "O"],
  ["thaw-time", "O"],
  ["turkey-thaw-time", "O"],
  ["coffee-brew-ratio", "O"],
  ["fryer-oil-turnover", "O"],
  ["keg-yield", "O"],
  ["beverage-co2-duration", "O"],
  ["dough-ball-scaling", "O"],
  ["fermentation-time-q10", "O"],
  ["covers-per-labor-hour", "O"],
  ["par-level-order", "O"],
  ["tphc-window", "O"],
  ["steam-kettle-heatup", "O"],
  ["hot-holding-energy", "O"],

  ["pacing-distance", "P"], ["bearing-conversion", "P"], ["slope-avalanche", "P"],
  ["backcountry-needs", "P"], ["utm-conversion", "P"], ["solar-times", "P"],
  ["lightning-countdown", "P"], ["magnetic-declination", "P"],
  // spec-v24 conduit-bending / audio + spec-v25 surveying additions.
  ["conduit-offset", "A"], ["conduit-saddle", "A"], ["conduit-90-stub", "A"],
  ["weld-heat-input", "E"], ["metal-weight", "E"], ["layout-squaring", "E"],
  ["horizontal-curve", "E"], ["spiral-curve", "E"], ["compound-curve", "E"], ["reverse-curve", "E"], ["vertical-curve", "E"], ["earthwork-end-area", "E"], ["slope-stake-cut-fill", "E"],
  ["curve-deflection-stakeout", "E"],
  ["superelevation", "E"], ["superelevation-safe-curve-speed", "E"], ["vertical-curve-sight-distance", "E"], ["sag-vertical-curve", "E"], ["sag-vertical-curve-comfort", "E"], ["horizontal-sightline-offset", "E"],
  ["rolling-offset", "G"],
  ["speaker-impedance", "N"], ["decibel-converter", "N"], ["amp-power-spl", "N"], ["lighting-beam", "N"], ["lighting-throw-for-pool", "N"],
  ["area-by-coordinates", "P"], ["traverse-closure", "P"], ["hiking-time", "P"],
  // spec-v1394..v1401: the 2026-08-26 trade-expansion Group P band.
  ["three-point-resection", "P"],
  ["slope-staking", "P"],
  ["grade-rod-cut-fill", "P"],
  ["map-scale-conversion", "P"],
  ["contour-slope", "P"],
  ["helicopter-lz-sizing", "P"],
  ["litter-carry-team", "P"],

  ["historical-pricing", "Q"],

  ["straight-line-depreciation", "R"], ["macrs-depreciation", "R"], ["section-179", "R"],
  ["se-tax", "R"], ["estimated-tax", "R"], ["payroll-withholding", "R"],
  ["loan-amortization", "R"], ["breakeven", "R"], ["sales-tax-compound", "R"],
  ["inventory-turnover", "R"], ["cash-conversion-cycle", "R"], ["mileage-rollup", "R"],
  ["home-office", "R"],


  ["molarity-dilution", "T"], ["serial-dilution", "T"], ["molecular-weight", "T"],
  ["mass-moles", "T"], ["ideal-gas-law", "T"], ["van-der-waals", "T"], ["arrhenius-equation", "T"], ["clausius-clapeyron", "T"], ["osmolarity", "T"], ["nernst-equation", "T"], ["rcf-rpm", "T"], ["resuspension-volume", "T"],
  ["pcr-master-mix", "T"], ["beer-lambert", "T"], ["henderson-hasselbalch", "T"],
  ["hemocytometer", "T"], ["od600-cell-count", "T"],

  // v12 Group U: Veterinary.

  // v12 Group V: EMS / Pre-hospital.

  // v12 Group W: Pilots / Aviation.

  // v12 Group X: Real Estate.
  ["ltv", "X"], ["dti", "X"], ["piti", "X"],
  ["exchange-1031-timeline", "X"], ["section-121-exclusion", "X"], ["property-tax", "X"],
  ["cap-rate-dscr", "X"], ["cash-on-cash", "X"], ["commission-split", "X"],
  ["amortization-schedule", "X"], ["cost-of-waiting", "X"], ["closing-costs", "X"],
  ["rental-worksheet", "X"],
  ["loan-limits", "X"], ["hud-fmr", "X"],
  ["mortgage-point-breakeven", "X"], ["per-diem-interest", "X"], ["mortgage-reserves", "X"],
  ["rent-vs-buy", "X"],

  // v12 Group Y: Educators / K-12.
  ["readability", "Y"],
  ["statistics-quickread", "Y"],
  ["quadratic-formula", "Y"],
  ["scientific-notation", "Y"],
  ["significant-figures", "Y"],
  ["codon-table", "Y"],
  ["base-converter", "Y"],
  ["gpa-calculator", "Y"],
  ["confidence-interval", "Y"],
  ["sample-size-for-margin", "Y"],
  ["linear-system-2x2", "Y"],
  ["lexile-band", "Y"],
  ["standards-based-grade", "Y"],
  ["bell-curve-zscore", "Y"],
  ["alternate-readability", "Y"],
  ["periodic-element", "Y"], ["pearson-correlation", "Y"],
  ["chi-square-gof", "Y"], ["linear-regression", "Y"],
  ["curve-grade-scaler", "Y"],

  // v23 Part II batch 2 (15 new tiles)
  ["trap-seal-loss", "B"], ["water-meter-sizing", "B"],
  ["drying-chamber-co2", "D"],
  ["wall-bracing-length", "E"], ["deck-ledger-fasteners", "E"],
  ["cargo-securement-wll", "J"], ["fuel-tax-ifta", "J"],
  ["screw-conveyor", "K"], ["screw-conveyor-rpm", "K"],
  ["helical-spring-rate", "K"], ["spring-natural-frequency", "K"],
  // spec-v1010 spring wire stress (Wahl), solid height, buckling screen
  ["spring-wire-stress", "K"],
  ["gear-tooth-bending-stress", "K"], ["gear-dynamic-tooth-stress", "K"], ["gear-contact-stress", "K"], ["aerodynamic-drag-force", "K"], ["vehicle-road-load-power", "K"], ["planetary-gear-ratio", "K"], ["band-brake-torque", "K"], ["centrifugal-force", "K"], ["torsion-spring-rate", "K"], ["universal-joint-speed", "K"], ["slider-crank-piston-position", "K"], ["scotch-yoke-motion", "K"], ["toggle-mechanism-force", "K"], ["inclined-plane-force", "K"], ["wedge-force", "K"], ["impact-load-factor", "K"], ["hydraulic-accumulator-volume", "K"], ["projectile-range", "K"], ["free-fall-drop", "K"], ["terminal-velocity", "K"],
  ["pesticide-rei-phi", "L"],
  ["backflow-test-psi", "M"],
  ["gel-percent-agarose", "T"],
  ["depreciation-recapture", "X"], ["rent-roll-vacancy", "X"],

  // v26 electrician / plumber / pipefitter (Groups A, B, G)
  ["motor-feeder-multiple", "A"], ["transformer-conductor-protection", "A"], ["feeder-tap-rule", "A"],
  ["mixed-water-temp", "B"], ["pressure-tank-drawdown", "B"], ["pipe-velocity", "B"],
  ["wsfu-demand", "B"], ["supply-pressure-budget", "B"],
  ["roof-drain-sizing", "B"], ["sump-basin-sizing", "B"],
  ["overflow-scupper-sizing", "B"], ["scupper-width-for-flow", "B"], ["sewage-force-main-velocity", "B"], ["drywell-infiltration", "B"], ["stormwater-detention-volume", "B"],
  ["gas-appliance-demand", "B"], ["tpr-discharge", "B"],
  ["pipe-support-spacing", "B"], ["softener-sizing", "B"],
  ["pipe-fitting-takeout", "G"], ["pipe-miter-cut", "G"],
  ["pipe-template-wrap", "G"], ["flange-bolt-torque", "G"],

  // v27 welding bench (E), sheet-metal bench (C), rigger's bench (G)
  ["fillet-weld-strength", "E"], ["round-to-rect-duct", "C"], ["flat-oval-duct", "C"], ["fixed-orifice-target-superheat", "C"], ["center-of-gravity-2point", "G"],
  ["bolt-circle", "G"],
  ["decimal-to-fraction", "G"],
  ["sine-bar", "G"],
  ["thread-pitch", "G"],
  // spec-v503 bolt proof, yield, and tensile load (SAE J429)
  ["bolt-proof-load", "G"],

  // v40 machine-shop & fab bench (new calc-shop.js module; mixed group letters K/G/E)
  ["machining-time", "K"], ["material-removal-rate", "K"], ["turning-surface-finish", "K"], ["feed-for-surface-finish", "K"],
  ["taper-calc", "K"], ["taper-diameter", "K"], ["dovetail-over-pins", "K"], ["tailstock-setover", "K"], ["dividing-head", "K"],
  ["tire-contact-patch", "K"],
  ["thread-measure-wire", "G"], ["thread-pitch-dia-from-wires", "G"], ["punch-force", "G"], ["punch-capacity", "G"],
  ["press-brake-tonnage", "E"], ["press-brake-max-thickness", "E"], ["weld-duty-cycle", "E"], ["carbon-equivalent", "E"],
  ["shielding-gas-runtime", "E"], ["oxyfuel-cutting-gas", "E"], ["weld-preheat-fuel", "E"], ["weld-cost-per-foot", "E"],

  // v129..v134 metal-trades batch (calc-fab.js): weld estimating + plate forming (E) + shrink fit (G)
  ["weld-metal-volume", "E"], ["wire-feed-deposition", "E"], ["wire-feed-speed-for-deposition", "E"], ["weld-transverse-shrinkage", "E"],
  ["weld-group-eccentric", "E"], ["min-bend-radius", "E"], ["bend-springback", "E"], ["shrink-fit", "G"],
  ["weld-dilution", "E"], ["weld-deposit-composition", "E"], ["weld-passes-arc-time", "E"], ["weld-travel-speed", "E"],
  // spec-v802 coil / roll stock length (calc-fab.js, group E)
  ["coil-length", "E"], ["barstock-cutlist", "E"], ["bar-nesting", "E"], ["sheet-metal-gauge", "E"], ["vessel-head-volume", "E"],
  // v135 machining cut-planning (calc-machining.js)
  ["spindle-power-torque", "K"], ["spindle-max-mrr", "K"],

  // v41 machine-shop & fab bench batch 2 (calc-shop.js; natural group letters K/G)
  ["tap-drill-size", "K"], ["rolled-blank", "G"],

  // v54 compound miter for crown molding (calc-shop.js; Group E carpentry)
  ["compound-miter", "E"],
  ["tolerance-stack-rss", "G"], ["cone-flat-pattern", "G"], ["frustum-volume", "G"], ["regular-polygon", "G"], ["ellipse-area-perimeter", "G"], ["spherical-cap-volume", "G"], ["parabolic-segment", "G"], ["pyramid-frustum-volume", "G"], ["torus-volume", "G"], ["ellipsoid-volume", "G"], ["annulus-area", "G"], ["circular-sector", "G"], ["paraboloid-volume", "G"], ["cylindrical-wedge-volume", "G"], ["barrel-volume", "G"], ["tank-volume-dished-heads", "G"], ["spherical-zone-volume", "G"], ["oval-tank-volume", "G"], ["cone-bottom-tank-volume", "G"], ["tapered-tank-volume", "G"], ["windrow-stockpile-volume", "E"], ["flat-top-stockpile-volume", "E"], ["spur-gear-geometry", "K"], ["worm-gear-geometry", "K"], ["gear-undercut-backlash", "K"], ["gear-identification", "K"], ["gear-chordal-thickness", "K"],
  // spec-v1406..v1411: the 2026-08-26 trade-expansion rotating-equipment, hydraulics, and curtain wall band.
  ["rotor-balance-grade", "G"],
  ["bearing-regrease", "G"],
  ["plasma-cut-speed", "G"],
  ["hydraulic-reservoir-cooler", "G"],
  ["curtain-wall-mullion-deflection", "E"],
  // spec-v511 interference press-fit pressure and holding force
  ["press-fit-pressure", "G"],
  ["press-fit-interference-for-force", "G"],
  // spec-v512 roller chain length in pitches (ANSI B29.1)
  ["roller-chain-length", "K"],
  // spec-v801 sprocket pitch diameter (ANSI B29.1)
  ["sprocket-pitch-diameter", "K"], ["cylinder-storage-separation", "E"],
  // spec-v504 rolling-bearing L10 rating life (ISO 281)
  ["bearing-l10-life", "K"], ["bearing-max-load", "K"], ["bearing-equivalent-load", "K"], ["fatigue-safety-factor", "K"], ["endurance-limit-marin", "K"], ["fatigue-finite-life", "K"], ["fatigue-notch-sensitivity", "K"], ["fatigue-miner-damage", "K"], ["fatigue-combined-loading", "K"], ["power-screw-torque", "K"], ["disk-clutch-torque", "K"], ["clutch-engagement-energy", "K"], ["euler-johnson-column", "K"], ["column-secant-formula", "K"], ["thick-wall-cylinder-stress", "K"], ["rack-and-pinion", "K"], ["plain-bearing-pressure-pv", "K"], ["flange-coupling-torque", "K"],
  // spec-v509 countersink diameter and cutting depth
  ["countersink-depth", "K"],
  ["countersink-diameter-from-depth", "K"],
  // spec-v513 shaft key and keyseat size (ANSI B17.1)
  ["keyseat-key-size", "K"], ["knurl-blank-diameter", "K"], ["grinding-wheel-rpm", "K"], ["reaming-drill-allowance", "K"], ["taylor-tool-life", "K"],
  // spec-v1402..v1412: the 2026-08-26 trade-expansion machining and fabrication band.
  ["drill-feed-thrust", "K"],
  ["band-saw-blade-pitch", "K"],
  ["tube-bend-wall-thinning", "E"],
  ["counterbore-depth", "K"],
  ["weld-cooling-rate-t85", "E"],
  ["weld-preheat-cet", "E"],
  ["interpass-temperature-control", "E"],

  // v43 cross-trade tank gauging (calc-cross.js)
  ["tank-volume", "G"], ["linear-interpolation", "G"], ["radiant-heat-exchange", "G"],

  // v44 cross-trade circular-arc layout (calc-layout.js)
  ["circular-arc", "G"], ["circular-segment-area", "G"], ["triangle-sas", "G"], ["triangle-sss", "G"], ["triangle-asa", "G"], ["triangle-ssa", "G"],
  ["circular-arc-rise-from-radius", "G"],

  // v47 cross-trade circle-from-3-points layout (calc-layout.js)
  ["circle-from-3-points", "G"],

  // v55 cross-trade regular-polygon miter & layout (calc-layout.js)
  ["polygon-miter", "G"],

  // v57 cross-trade equal-spacing layout (calc-layout.js)
  ["equal-spacing", "G"],

  // v28 low-voltage / data / security cabling (Group A pending Group-Z signoff)
  ["fiber-loss-budget", "A"], ["fiber-max-length", "A"], ["wireless-fspl", "A"], ["fresnel-zone-clearance", "A"], ["wireless-link-budget", "A"], ["cable-tray-fill", "A"], ["cctv-storage", "A"], ["cctv-retention-days", "A"],
  ["speaker-70v-line", "A"], ["standby-battery-sizing", "A"], ["standby-battery-runtime", "A"], ["coax-rg-loss", "A"],
  ["camera-lens-fov", "A"], ["camera-max-distance-for-ppf", "A"], ["ceiling-speaker-coverage", "A"], ["ceiling-speaker-coverage-angle", "A"], ["structured-cabling-channel", "A"], ["lv-cable-pull-footage", "A"], ["cable-support-jhook", "A"], ["access-control-power-supply", "A"], ["fire-alarm-nac-voltage-drop", "A"], ["loop-signal-scaling", "A"], ["dp-flow-signal-scaling", "A"], ["rtd-resistance-to-temp", "A"], ["pulse-flowmeter-k-factor", "A"], ["loop-voltage-budget", "A"], ["thermistor-beta-temp", "A"], ["thermistor-steinhart-hart", "A"], ["dp-level-hydrostatic", "A"], ["pid-tuning-ziegler-nichols", "A"],

  // v29 pipe / raceway field-layout bench (deepens Groups B, A, G)
  ["pipe-cold-spring", "B"], ["raceway-expansion-fitting", "A"], ["pipe-spacing-rack", "G"],

  // v30 metal / air / refrigerant bench (deepens Groups E, C)
  ["groove-weld-strength", "E"], ["groove-weld-length-for-load", "E"], ["duct-static-pressure-total", "C"], ["compression-ratio-refrig", "C"], ["duct-transition-length", "C"], ["duct-static-regain", "C"],

  // v65 Group Z (Rigging and Heavy Lift)
  ["cg-load-share", "Z"], ["crane-net-capacity", "Z"], ["crane-ground-bearing", "Z"], ["crane-power-line-clearance", "Z"],
  ["sling-d-d-efficiency", "Z"], ["wind-on-load", "Z"], ["max-wind-speed-for-lift", "Z"], ["tagline-force", "Z"], ["tandem-lift-share", "Z"],
  // v66 Group Z hardware and below-the-hook
  ["shackle-eyebolt-wll", "Z"], ["spreader-beam", "Z"], ["spreader-beam-min-height", "Z"], ["forklift-capacity-derate", "Z"],
  ["roller-jack-force", "Z"], ["chain-lever-hoist", "Z"], ["block-redirect-load", "Z"], ["block-redirect-max-angle", "Z"], ["reeving-parts-of-line", "Z"], ["guy-wire-tension", "Z"],
  // v67 Group E earthwork and excavation deepening
  ["soil-swell-shrink", "E"], ["haul-cycle-production", "E"], ["loader-production", "E"], ["dozer-production", "E"], ["compaction-roller-production", "E"], ["ripper-production", "E"], ["rusle-soil-loss", "E"], ["riprap-d50", "E"], ["riprap-tonnage", "E"], ["silt-fence-drainage", "E"], ["check-dam-spacing", "E"], ["sediment-basin-volume", "E"], ["erosion-blanket-coverage", "E"], ["hydroseed-mix", "E"], ["rock-construction-entrance", "E"], ["dewatering-rate", "E"],
  ["spoil-setback", "E"], ["pipe-bedding-backfill", "E"], ["pipe-flotation", "E"], ["restrained-pipe-length", "E"], ["hdd-pullback", "E"], ["dust-control-water", "E"], ["haul-road-resistance", "E"], ["dump-truck-loads", "E"], ["unit-cost-earthwork", "E"], ["soil-stabilization-quantity", "E"], ["flexible-pipe-deflection", "E"],
  // v68 Group L tree care and arborist rigging
  ["log-limb-weight", "L"], ["tree-rigging-shock", "L"], ["felling-notch-hinge", "L"],
  ["porta-wrap-friction", "L"], ["chipper-debris", "L"],
  ["basal-area-prism", "L"],
  ["reineke-sdi", "L"],
  ["thinning-target-tpa", "L"],
  ["quadratic-mean-diameter", "L"],
  ["trunk-decay-strength", "L"],
  ["trunk-min-shell-thickness", "L"],
  ["tree-open-cavity", "L"], ["tree-appraisal-ctla", "L"],
  ["tree-protection-zone", "L"],
  ["tree-crz-encroachment", "L"],
  ["crown-pruning-dose", "L"],
  ["tree-height-clinometer", "L"],
  ["firewood-cord", "L"],
  ["nozzle-flow-pressure", "L"], ["spray-drift-buffer", "L"], ["sprayer-field-capacity", "L"],
  // v69 surface prep, coatings, and abatement (Groups E and D)
  ["coating-coverage-dft", "E"], ["abrasive-blast", "E"], ["abatement-containment", "D"],

  // spec-v90..v100 additions
  ["food-cost-percentage", "O"],
  ["prime-cost", "O"],
  ["pour-cost", "O"],
  ["menu-engineering", "O"],
  ["kitchen-sanitizer-ppm", "O"],
  ["drink-abv-dilution", "O"], ["abv-from-gravity", "O"],
  ["overrun-percent", "O"],
  ["reserve-capacity-amp-hours", "K"], ["battery-charge-time", "K"],
  ["floor-area-ratio", "X"],
  ["winch-fleet-angle", "N"],
  ["sacrificial-anode-life", "K"],
  ["draft-beer-line-balance", "O"],
  ["rolling-sphere-protection", "A"],
  ["deck-board-takeoff", "E"],
  ["shadow-length", "A"], ["solar-altitude-angle", "A"], ["solar-azimuth-angle", "A"], ["solar-time-correction", "A"],
  ["engine-bmep", "K"],
  ["compressor-displacement", "C"], ["compressor-volumetric-efficiency", "C"],
  ["fresh-concrete-temp", "E"],
  ["glidepath-descent-rate", "K"],
  ["turn-radius-bank", "K"],
  ["climb-gradient-roc", "K"],
  ["concrete-yield", "E"],
  ["rough-opening-size", "E"],
  ["closet-shelf-takeoff", "E"], ["cabinet-linear-feet", "E"], ["drip-edge-takeoff", "E"], ["valley-flashing-takeoff", "E"],
  ["countertop-overhang-support", "E"],
  ["glass-weight", "E"],
  ["fineness-modulus", "E"], ["fine-aggregate-grading", "E"], ["soil-gradation-coefficients", "E"],
  ["water-cement-ratio", "E"],
  // spec-v803 ASCE 7 live load reduction
  ["asce-live-load-reduction", "E"],
  ["load-profitability", "J"],
  ["fuel-surcharge", "J"],
  ["maintenance-reserve", "J"],
  ["led-video-wall", "N"],
  ["projector-brightness", "N"],
  ["projector-max-screen-size", "N"],
  ["room-acoustics", "N"], ["eyring-reverberation", "N"], ["partition-mass-law-tl", "N"], ["speed-of-sound-air", "N"], ["room-absorption-target", "N"],
  ["counterweight-arbor-load", "N"],
  ["led-tape-run", "N"], ["led-tape-max-run", "N"], ["led-resistor", "N"],
  ["pool-volume", "M"], ["pool-tile-coping-perimeter", "M"], ["pool-interior-finish-volume", "M"], ["oil-water-separator-sizing", "M"], ["particle-settling-velocity", "M"],
  ["pool-alkalinity-adjust", "M"],
  ["pool-cya-dose", "M"],
  ["pool-salt-dose", "M"], ["pool-calcium-hardness-dose", "M"],
  ["pool-chlorine-dose", "M"], ["pool-heater-btu", "M"], ["pool-heater-size", "M"], ["breakpoint-chlorination", "M"],
  ["fence-estimate", "E"],
  ["post-hole-concrete", "E"], ["concrete-premix-bags", "E"],
  ["thinset-coverage", "E"], ["cement-board-takeoff", "E"], ["step-flashing-count", "E"],
  ["flooring-takeoff", "E"],
  ["control-joint-spacing", "E"],
  ["rebar-lap-splice", "E"],
  ["paver-patio", "E"],
  ["retaining-wall-block", "E"], ["srw-geogrid-spacing", "E"],
  ["attic-ventilation", "E"], ["crawl-space-ventilation", "E"], ["powered-attic-ventilator", "E"],
  ["gutter-downspout", "E"], ["gutter-downspout-takeoff", "E"], ["soffit-ridge-vent-count", "E"],
  ["assembly-r-value", "C"],
  ["blown-insulation-coverage", "C"],
  // spec-v233..v235 heat-pump heating-mode batch
  ["heat-pump-seasonal-energy", "C"], ["dual-fuel-balance-point", "C"], ["heat-pump-cold-capacity", "C"],
  // spec-v239..v241 compressed-air energy batch
  ["air-leak-cost", "C"], ["compressed-air-power", "C"], ["compressed-air-pressure-drop", "C"], ["air-pressure-setpoint-savings", "C"],
  // spec-v275..v277 ventilation-and-recovery batch
  ["erv-sensible-recovery", "C"], ["mua-tempering-load", "C"], ["dcv-co2-ventilation", "C"],
  // spec-v278..v280 NEC conductor-and-overcurrent-sizing batch
  ["motor-overload-sizing", "A"], ["service-conductor-sizing", "A"], ["insulation-resistance-pi", "A"], ["continuous-load-ocpd", "A"],
  // spec-v499 motor locked-rotor kVA from code letter (NEC 430.7(B))
  ["motor-locked-rotor-kva", "A"], ["motor-max-hp-for-starting-current", "A"],
  // spec-v521 motor short-circuit contribution (first cycle)
  ["motor-fault-contribution", "A"],
  // spec-v523 harmonic parallel-resonance order
  ["harmonic-resonance", "A"], ["capacitor-bank-for-resonance-order", "A"],
  // spec-v524 total demand distortion limit check (IEEE 519)
  ["tdd-ieee-519", "A"], ["rlc-reactance-resonance", "A"],
  // spec-v525 neutral grounding resistor sizing (IEEE 142)
  ["neutral-grounding-resistor", "A"],
  // spec-v1420..v1422: the 2026-08-26 trade-expansion electrical band.
  ["grounding-grid-conductor", "A"],
  ["selective-coordination-screen", "A"],
  ["fuse-let-through", "A"],
  ["circuit-capacity-watts", "A"],
  ["solar-panels-for-battery", "A"],
  ["conductor-size-for-amps", "A"],
  ["amps-watts-kva", "A"],
  ["wire-weight", "A"],
  // spec-v1425..v1434: the 2026-08-26 trade-expansion specialty-trades band.
  ["elevator-handling-capacity", "E"],
  ["glass-thickness-wind", "E"],
  ["awning-canopy-load", "E"],
  ["garage-door-torsion-spring", "E"],
  ["window-film-shgc", "E"],
  ["igu-u-factor", "E"],
  ["escalator-capacity", "E"],
  // spec-v1435..v1444: the 2026-08-26 trade-expansion industrial and finishing band.
  ["pneumatic-cylinder-scfm", "G"],
  ["bucket-elevator-capacity", "G"],
  ["cyclone-separator-sizing", "G"],
  ["gas-strut-force", "G"],
  ["spray-booth-airflow", "G"],
  ["powder-coating-coverage", "G"],
  ["plating-tank-current", "G"],
  ["heat-treat-soak-time", "G"],
  ["quench-severity", "G"],
  ["belt-conveyor-tension-power", "G"],
  // spec-v1445..v1449: the 2026-08-26 trade-expansion restoration and finish band (v1449 cut).
  ["water-extraction-rate", "D"],
  ["sewage-loss-disposal", "D"],
  ["spray-tip-selection", "E"],
  ["texture-material-takeoff", "E"],
  ["dust-collection-duct", "G"],
  ["carburetor-altitude-jetting", "K"],
  ["step-touch-voltage", "A"],
  ["ground-potential-rise", "A"], ["max-grid-resistance-for-touch", "A"],
  ["sccr-combination", "A"],
  // spec-v522 reduced-voltage starter current and torque
  ["reduced-voltage-starter", "A"],
  ["vfd-reflected-wave", "A"], ["rotary-phase-converter-sizing", "A"], ["motor-acceleration-time", "A"], ["motor-rms-hp", "A"],
  // spec-v493 NEC 445.13 generator output conductor at 115%
  ["generator-conductor-445", "A"],
  // spec-v519 NEC 220.87 existing-facility load by peak demand
  ["existing-load-220-87", "A"],
  ["ev-load-management-ems", "A"],
  ["ev-charger-throttle", "A"],
  // spec-v281..v283 steel members-and-connections depth batch
  ["steel-beam-ltb", "E"], ["steel-cb", "E"], ["steel-block-shear", "E"], ["steel-tension-member", "E"], ["staggered-net-width", "E"],
  // spec-v284..v286 reinforced-concrete member depth batch
  ["rc-column-axial", "E"], ["rc-column-steel-for-load", "E"], ["rc-punching-shear", "E"], ["rc-hook-development", "E"], ["rc-headed-bar-development", "E"],
  // spec-v1008 ACI 318-19 one-way shear without stirrups (detailed size-effect method)
  ["rc-one-way-shear", "E"],
  // spec-v1009 ACI 318-19 minimum shear reinforcement + section-size limit
  ["rc-min-shear-reinforcement", "E"],
  // spec-v287..v289 geotechnical foundation depth batch
  ["soil-settlement-elastic", "E"], ["elastic-settlement-allowable-pressure", "E"], ["pile-axial-capacity", "E"], ["pile-length-for-capacity", "E"], ["slope-stability-infinite", "E"], ["slope-failure-depth-for-fs", "E"], ["frost-depth-berggren", "E"],
  // spec-v290..v292 NDS wood-member depth batch
  ["wood-bearing-perpendicular", "E"], ["wood-tension-member", "E"], ["wood-row-group-tearout", "E"], ["wood-combined-bending-axial", "E"], ["wood-tension-bending", "E"],
  // spec-v293..v295 steel connection/detailing depth batch
  ["steel-web-local-strength", "E"], ["steel-bolt-slip-critical", "E"], ["slip-critical-with-tension", "E"], ["steel-fillet-weld-size", "E"],
  // spec-v296..v298 ASCE 7 wind-and-snow load depth batch
  ["wind-cc-pressure", "E"], ["snow-drift-load", "E"], ["wind-mwfrs-pressure", "E"], ["wind-gust-effect-factor", "E"], ["wind-velocity-pressure-exposure-coefficient", "E"],
  ["wind-solid-sign", "E"],
  ["snow-unbalanced-gable", "E"],
  ["rain-on-snow-surcharge", "E"], ["sliding-snow-load", "E"], ["snow-guard-layout", "E"], ["minimum-roof-snow", "E"],
  // spec-v299..v301 reinforced-concrete depth-2 batch
  ["rc-slab-min-thickness", "E"], ["rc-slab-max-span-for-thickness", "E"], ["rc-doubly-reinforced", "E"], ["rc-shear-friction", "E"],
  ["concrete-elastic-modulus", "E"], ["concrete-strength-from-modulus", "E"], ["concrete-modulus-of-rupture", "E"], ["concrete-strength-from-rupture", "E"], ["concrete-cracking-moment", "E"], ["concrete-depth-for-cracking-moment", "E"], ["concrete-shrinkage-temperature-steel", "E"],
  ["t-beam-effective-flange-width", "E"], ["concrete-beam-min-flexural-steel", "E"], ["concrete-crack-control-spacing", "E"],
  // spec-v490 concrete bearing strength (ACI 318-19 §22.8)
  ["concrete-bearing-strength", "E"],
  // spec-v491 rebar compression development length (ACI 318-19 §25.4.9)
  ["rc-compression-dev-length", "E"],
  // spec-v497 long-term deflection multiplier (ACI 318-19 §24.2.4.1)
  ["concrete-effective-inertia", "E"], ["concrete-longterm-defl", "E"], ["concrete-immediate-deflection", "E"], ["concrete-cracked-inertia-doubly", "E"], ["concrete-cracked-inertia-tee", "E"],
  ["concrete-anchor-breakout", "E"],
  ["concrete-anchor-pullout", "E"],
  ["concrete-anchor-shear-breakout", "E"],
  ["concrete-anchor-pryout", "E"],
  ["concrete-anchor-steel-strength", "E"],
  ["concrete-anchor-interaction", "E"],
  ["concrete-anchor-blowout", "E"],
  ["rc-slender-column-magnify", "E"],
  ["concrete-corbel-bracket", "E"],
  // spec-v302..v304 site-hydraulics depth batch (calc-plumbing.js Group B)
  ["time-of-concentration", "B"], ["orifice-flow", "B"], ["orifice-diameter-for-flow", "B"], ["tank-drain-time", "B"], ["channel-froude-number", "B"], ["channel-normal-depth", "B"], ["trapezoidal-channel-flow", "B"], ["hydraulic-jump", "B"], ["specific-energy", "B"],
  ["velocity-head", "B"], ["flow-continuity", "B"], ["bernoulli-head", "B"],
  // spec-v305..v307 pump-and-fluid fundamentals batch (calc-hvac.js Group C)
  ["reynolds-number-pipe", "C"], ["hydronic-gpm-deltat", "C"], ["pump-specific-speed", "C"], ["pump-suction-specific-speed", "C"],
  // spec-v308..v310 geotechnical depth-2 batch (calc-geotech.js Group E)
  ["soil-consolidation-settlement", "E"], ["overconsolidated-settlement", "E"], ["secondary-compression-settlement", "E"], ["settlement-limit-load", "E"], ["footing-eccentric-pressure", "E"], ["boussinesq-surcharge-wall", "E"],
  // spec-v311..v313 field-surveying depth batch (calc-survey.js Group P)
  ["differential-leveling", "P"], ["level-loop-adjustment", "P"], ["stadia-distance", "P"], ["taping-corrections", "P"], ["taping-normal-tension", "P"], ["azimuth-bearing-conversion", "P"],
  ["cogo-forward-point", "P"], ["distance-distance-intersection", "P"],
  ["edm-slope-reduction", "P"],
  ["leveling-curvature-refraction", "P"],
  ["grid-to-ground", "P"],
  ["cogo-inverse-locate", "P"],
  // spec-v314..v316 steel beam-column-and-connection depth batch
  ["steel-h1-interaction", "E"], ["steel-b1-amplifier", "E"], ["steel-b2-amplifier", "E"], ["steel-effective-length-k", "E"], ["steel-column-stiffness-ratio-g", "E"], ["steel-tau-b-stiffness-reduction", "E"], ["steel-bolt-tension-shear", "E"],
  // spec-v317..v319 machining depth batch (calc-machining.js Group K)
  ["radial-chip-thinning", "K"], ["boring-bar-deflection", "K"], ["boring-bar-max-overhang", "K"], ["ballnose-scallop-height", "K"], ["ballnose-feed-cusp", "K"],
  // spec-v320..v322 refrigeration-cycle batch (calc-refrigerant.js Group C)
  ["refrigerant-mass-flow", "C"], ["refrigeration-cop", "C"], ["condenser-heat-rejection", "C"], ["condenser-cop-for-heat-rejection", "C"],
  ["walk-in-cooler-load", "C"], ["product-pull-down-load", "C"], ["product-pull-down-time", "C"], ["evaporator-td-dtd", "C"],
  ["flash-gas-subcool", "C"],
  ["hydronic-buffer-tank", "C"], ["outdoor-reset-ratio", "C"], ["hydronic-injection-mixing", "C"], ["valve-authority", "C"],
  ["buffer-tank-loop-credit", "C"],
  // spec-v323..v325 engine-build performance batch (calc-mechanic.js Group K)
  ["injector-size", "K"], ["injector-max-hp", "K"], ["mean-piston-speed", "K"], ["max-rpm-from-piston-speed", "K"], ["trap-speed-horsepower", "K"], ["et-horsepower", "K"],
  // spec-v326..v328 soil characterization / QC batch (calc-earthwork.js Group E)
  ["relative-compaction", "E"], ["soil-relative-density", "E"], ["water-for-compaction", "E"], ["soil-phase-relations", "E"], ["soil-permeability", "E"], ["atterberg-indices", "E"], ["soil-activity", "E"],
  // spec-v329..v331 building-energy batch (calc-hvac.js Group C)
  ["building-ua", "C"], ["degree-day-energy", "C"], ["envelope-upgrade-savings", "C"], ["wall-condensation-gradient", "C"],
  ["duct-heat-gain", "C"], ["grille-face-velocity", "C"], ["air-density-correction", "C"],
  ["adpi-diffuser-selection", "C"],
  ["vibration-isolation", "C"], ["isolator-deflection", "C"],
  ["moist-air-enthalpy", "C"], ["drybulb-from-enthalpy", "C"], ["cooling-coil-total-load", "C"], ["coil-bypass-factor", "C"],
  ["fan-affinity-laws", "C"], ["fan-sheave-for-target-cfm", "C"], ["pitot-traverse-cfm", "C"], ["pitot-traverse-average", "C"], ["dp-flow-meter", "C"], ["gas-dp-flow-meter", "C"], ["orifice-pressure-loss", "C"], ["orifice-discharge-coefficient", "C"], ["outside-air-percent-temps", "C"],
  ["colebrook-friction-factor", "C"], ["thrust-block-sizing", "B"], ["thrust-block-max-pressure", "B"], ["hydrant-available-flow", "F"], ["fall-arrest-clearance", "F"], ["fall-arrest-anchorage", "F"],
  ["nfa-fireground-flow", "F"],
  ["iowa-rate-of-flow", "F"],
  ["relay-pump-distance", "F"],
  ["draft-lift-max", "F"],
  ["vacuum-lift-reading", "F"],
  ["tanker-shuttle-flow", "F"],
  ["tanker-shuttle-cycle", "F"],
  ["tanker-fleet-size", "F"],
  ["foam-eductor-limit", "F"], ["extinguisher-coverage", "F"],
  // spec-v332..v334 wood-fastener withdrawal batch (calc-construction.js Group E)
  ["wood-nail-withdrawal", "E"], ["wood-nail-lateral", "E"], ["wood-lag-withdrawal", "E"], ["wood-screw-withdrawal", "E"],
  ["cantilever-beam", "E"], ["section-properties", "E"], ["combined-stress-axial-bending", "E"],
  ["shaft-torsion", "E"], ["shaft-diameter-for-torsion", "E"], ["thermal-stress-restrained", "E"], ["thermal-stress-max-deltat", "E"], ["hoop-stress-thin-wall", "E"], ["hoop-stress-mawp", "E"],
  ["seismic-design-spectral-acceleration", "E"], ["seismic-story-drift", "E"], ["seismic-pdelta-stability", "E"],
  ["paint-mix-ratio", "K"],
  ["hydraulic-pump-horsepower", "K"], ["hydraulic-drive-flow-limit", "K"], ["hydraulic-motor-torque-speed", "K"], ["hydraulic-pump-flow", "K"], ["hydraulic-line-velocity", "K"], ["injector-flow-at-pressure", "K"], ["belt-deflection-tension", "K"], ["cooling-system-flow", "K"],
  ["prop-pitch-selection", "K"], ["engine-fuel-burn-gph", "K"], ["alternator-charging-load", "K"],
  // spec-v485 torque wrench extension / crowfoot correction (Group K)
  ["torque-adapter-correction", "K"],
  // spec-v500 density altitude and pressure altitude
  ["density-altitude", "K"], ["true-airspeed", "K"],
  // spec-v501 crosswind and headwind component
  ["crosswind-component", "K"],
  // spec-v502 displacement hull speed and speed/length ratio
  ["hull-speed", "K"], ["boat-persons-capacity", "K"], ["waterline-for-hull-speed", "K"], ["hull-displacement", "K"], ["sailboat-performance-ratios", "K"], ["flywheel-energy", "K"],
  // spec-v505 anchor rode scope and swing radius
  ["anchor-rode-scope", "K"],
  // spec-v506 turbocharger pressure ratio and charge-air temp
  ["turbo-pressure-ratio", "K"], ["turbo-max-boost-for-charge-temp", "K"],
  // spec-v507 Crouch planing-speed estimate
  ["crouch-planing-speed", "K"], ["crouch-hp-for-speed", "K"],
  // spec-v510 wheel offset and backspacing
  ["wheel-offset-backspacing", "K"],
  // spec-v514 brake pedal ratio and line pressure
  ["brake-pedal-hydraulic", "K"],
  // spec-v515 SAE J1349 dyno correction factor
  ["dyno-correction-sae", "K"],
  // spec-v516 aircraft weight and balance (CG envelope)
  ["aircraft-weight-balance", "K"],
  // spec-v517 ABYC E-11 marine DC wire sizing
  ["abyc-dc-wire", "K"],
  ["cutting-fluid-concentration", "K"],
  ["pull-box-sizing", "A"],
  ["lumen-method", "A"], ["room-cavity-ratio", "A"], ["luminaire-spacing-mh-ratio", "A"],
  ["condensate-drain", "C"], ["condensate-overflow-pan", "C"], ["condensate-trap-depth", "C"],
  ["recovery-cylinder", "C"],
  // spec-v1413..v1419: the 2026-08-26 trade-expansion Group C band.
  ["txv-capacity-check", "C"],
  ["defrost-cycle-sizing", "C"],
  ["damper-authority", "C"],
  ["chilled-water-delta-t", "C"],
  ["refrigerant-leak-rate", "C"],
  ["refrigerant-recovery-time", "C"],
  ["head-pressure-control", "C"],
  ["hvac-equipment-circuit", "C"],
  ["run-capacitor-microfarad", "C"],
  ["vacuum-decay-test", "C"],
  ["nitrogen-pressure-test", "C"],
  ["main-disinfection-chlorine", "B"],
  ["well-shock-chlorination", "B"],
  // spec-v1539..v1545 railroad track band (trade expansion 2, Group E)
  ["track-superelevation", "E"],
  ["degree-of-curve", "E"],
  ["cwr-neutral-temperature", "E"],
  ["rail-wear-condemning-limit", "E"],
  ["track-warp-fra-class", "E"],
  ["ballast-section-volume", "E"],
  ["turnout-frog-lead", "E"],
  // spec-v1648..v1658 elevator and escalator band (trade expansion 2, Group E)
  ["traction-roping-ratio", "E"],
  ["counterweight-balance", "E"],
  ["rope-safety-factor", "E"],
  ["buffer-stroke-speed", "E"],
  ["hoistway-venting", "E"],
  ["machine-room-heat", "E"],
  ["hydraulic-jack-pressure", "E"],
  ["step-chain-tension", "E"],
  ["door-closing-energy", "E"],
  ["governor-tripping-speed", "E"],
  ["guide-rail-bracket-span", "E"],
  // spec-v1571..v1581 door hardware and locksmithing band (trade expansion 2;
  // the two electrified-hardware tiles keep group "A")
  ["door-closer-opening-force", "E"],
  ["lock-backset-strike-layout", "E"],
  ["panic-hardware-force", "E"],
  ["electric-lock-power-budget", "A"],
  ["maglock-holding-leverage", "A"],
  ["master-key-bitting-capacity", "E"],
  ["key-cut-macs-check", "E"],
  ["door-undercut-transfer-air", "E"],
  ["fire-door-clearance", "E"],
  ["gate-operator-duty-cycle", "E"],
  ["revolving-door-throughput", "E"],
  // spec-v1507..v1516 mining, quarry, and drill-and-blast band (trade expansion 2, Group E)
  ["blast-powder-factor", "E"],
  ["blast-burden-spacing", "E"],
  ["blast-scaled-distance-ppv", "E"],
  ["blast-airblast-overpressure", "E"],
  ["blast-stemming-length", "E"],
  ["crusher-reduction-ratio", "E"],
  ["bond-work-index-power", "E"],
  ["circulating-load-ratio", "E"],
  ["screen-efficiency", "E"],
  ["pulp-density-solids", "E"],
  ["screen-deck-capacity", "E"],
  ["belt-feeder-capacity", "E"],
  ["belt-feeder-pull", "E"],
  ["dust-collector-air-to-cloth", "E"],
  ["dust-deflagration-vent-area", "E"],
  // spec-v1517..v1523 mining band, part 2 (spec-v1520 cut as a duplicate of
  // shotcrete-rebound-quantity, whose reverse check it became)
  ["mine-face-ventilation", "E"],
  ["pit-dewatering-staging", "E"],
  ["highwall-bench-geometry", "E"],
  ["rock-bolt-support-pressure", "E"],
  ["blast-fume-clearance-time", "E"],
  ["hoist-rope-safety-factor", "E"],
  ["friction-hoist-traction", "E"],
  // spec-v1596..v1604 trenchless band (v1596 and v1604 CUT as duplicates)
  ["hdd-bend-radius", "E"],
  ["hdd-fluid-volume", "E"],
  ["hdd-annular-pressure", "E"],
  ["locate-depth-offset", "E"],
  ["vacuum-excavation-spoil", "E"],
  ["pipe-bursting-pull-load", "E"],
  ["cipp-liner-thickness", "E"],
  ["cipp-fully-deteriorated", "E"],
  // spec-v1582..v1587 sawmill and forest-products band (Group L)
  ["lumber-recovery-overrun", "L"],
  ["kiln-drying-time", "L"],
  ["kiln-charge-water", "L"],
  ["bandmill-speed-bite", "L"],
  ["sawmill-residue-yield", "L"],
  ["log-truck-payload", "L"], ["lumber-weight", "L"],
  // spec-v1550..v1556 wind-energy band (Group A)
  ["tip-speed-ratio", "A"],
  ["wind-power-density-betz", "A"],
  ["wind-shear-hub-height", "A"],
  ["weibull-capacity-factor", "A"],
  ["turbine-density-correction", "A"],
  ["yaw-error-loss", "A"],
  ["gin-pole-uptower-lift", "A"],
  // spec-v1557..v1562 diving band (Group G)
  ["no-decompression-limit", "G"],
  ["surface-air-consumption", "G"],
  ["nitrox-mod", "G"],
  ["nitrox-ead", "G"],
  ["umbilical-air-supply", "G"],
  ["chamber-gas-volume", "G"],
  ["lift-bag-sizing", "G"],
  // spec-v109 service grounding / bonding / inverse voltage-drop (Group A)
  ["grounding-electrode-conductor", "A"],
  ["bonding-jumper", "A"],
  ["min-conductor-for-vd", "A"], ["max-circuit-length-for-vd", "A"], ["open-delta-transformer", "A"], ["conduit-nipple-60-fill", "A"],
  // spec-v121..v128 motors / feeders / fault / raceway / grounding / three-phase
  ["motor-synchronous-speed-slip", "A"], ["motor-pole-identification", "A"], ["motor-shaft-torque", "A"], ["motor-operating-cost", "A"], ["motor-run-hours-for-budget", "A"],
  ["multi-motor-feeder", "A"], ["conductor-short-circuit-withstand", "A"], ["conduit-thermal-expansion", "A"], ["conduit-expansion-max-run", "A"],
  ["egc-upsize-proportional", "A"], ["delta-wye-line-phase", "A"],
  // spec-v110 HVAC gas-heat start-up (Group C)
  ["gas-meter-clock", "C"], ["gas-meter-clock-target", "C"],
  ["furnace-temp-rise", "C"], ["furnace-airflow-to-rise", "C"],
  // spec-v218..v220 residential air-tightness and ventilation batch
  ["blower-door-ach50", "C"], ["ashrae-622-ventilation", "C"], ["infiltration-load", "C"],
  // spec-v111 fuel-gas altitude derate / NG-LP conversion (Group B)
  ["gas-altitude-derate", "B"],
  ["gas-fuel-conversion", "B"], ["wobbe-index", "B"], ["gas-appliance-connection", "B"],
  ["propane-vaporization-rate", "B"], ["propane-fill-outage", "B"], ["propane-regulator-sizing", "B"],
  ["lp-container-separation", "B"], ["propane-run-time", "B"],
  // spec-v112 storage water-heater sizing (Group B)
  ["water-heater-storage-sizing", "B"],
  // spec-v113 guard and handrail code check (Group E)
  ["guard-handrail-check", "E"], ["guard-post-load", "E"], ["egress-window-check", "E"], ["landing-check", "E"], ["room-size-check", "E"], ["heavy-object-floor-load", "E"], ["door-maneuvering-clearance", "E"], ["dryer-duct-length", "E"], ["smoke-alarm-placement", "E"], ["co-alarm-placement", "E"], ["egress-window-well", "E"], ["scaffold-guardrail-check", "E"], ["excavation-protection-trigger", "E"], ["scaffold-platform-check", "E"], ["temporary-stairway-check", "E"], ["flammable-cabinet-storage", "E"], ["material-stacking-limits", "E"],
  ["stair-code-check", "E"],
  // spec-v114 smooth-bore nozzle flow (Group F)
  ["smooth-bore-flow", "F"],
  ["smooth-bore-diameter-for-flow", "F"],
  // spec-v248..v250 fire-sprinkler system-design trio (calc-firesprinkler.js)
  ["fire-pump-curve", "F"], ["sprinkler-system-demand", "F"], ["sprinkler-protection-area-for-supply", "F"], ["sprinkler-head-layout", "F"], ["smoke-detector-spacing-count", "F"], ["drypipe-air-compressor", "F"], ["jockey-pump-sizing", "F"],
  ["sprinkler-pressure-demand", "F"],
  // spec-v1386..v1393: the 2026-08-26 trade-expansion Group F band.
  ["stairwell-pressurization", "F"],
  ["fire-tank-sizing", "F"],
  ["ppv-fan-sizing", "F"],
  ["hose-lay-section-count", "F"],
  ["sprinkler-obstruction", "F"],
  ["fdc-supply-check", "F"],
  ["radiant-exposure-separation", "F"],
  ["hydrant-spacing-count", "F"],
  // spec-v115 trucking weight compliance (Group J)
  ["gcwr-check", "J"],
  ["tire-load-check", "J"],
  // spec-v116 water disinfection (Group M)
  ["chlorine-demand", "M"], ["dechlorination-dose", "M"], ["float-method-flow", "M"], ["fluoride-feed-dose", "M"], ["two-source-blend", "M"],
  ["uv-dose", "M"], ["uv-required-exposure", "M"],
  ["population-equivalent", "M"],
  ["ras-flow-rate", "M"],
  ["ras-svi-settleability", "M"],
  ["was-srt-control", "M"],
  ["aeration-oxygen-demand", "M"],
  // spec-v117 rigging load / wire-rope (Group Z)
  ["multi-leg-sling", "Z"],
  ["wire-rope-strength", "Z"], ["wire-rope-diameter-for-wll", "Z"], ["wire-rope-stretch", "Z"],
  // spec-v484 spanned cable sag and tension (Group Z)
  ["spanline-sag-tension", "Z"], ["spanline-sag-for-tension", "Z"],
  ["bridle-leg-tension", "Z"],
  ["three-point-bridle", "Z"],
  ["beam-clamp-side-pull", "Z"], ["wire-rope-clips", "Z"],
  ["winch-drum-line-pull", "Z"],
  ["crane-outrigger-reaction", "Z"], ["crane-load-radius-boom", "Z"],
  ["lifting-lug-design", "Z"],
  // spec-v118 hay dry-matter (Group L)
  ["hay-dry-matter", "L"],
  ["hay-needed", "L"], ["round-bale-weight", "L"],
  ["compost-cn-blend", "L"],
  // spec-v207..v211 landscape irrigation and planting install cluster (Group L)
  ["sprinkler-precip-rate", "L"],
  ["sprinkler-gpm-for-precip", "L"],
  ["irrigation-zone-runtime", "L"],
  ["drip-zone-flow", "L"],
  ["plant-spacing-count", "L"],
  ["sod-takeoff", "L"],
  // spec-v212..v214 masonry grout / coursing and wallcovering (Group E)
  ["cmu-grout-volume", "E"], ["annular-grout-volume", "E"],
  ["masonry-coursing", "E"],
  ["wallpaper-rolls", "E"],
  // spec-v215..v217 roofing material-takeoff batch
  ["ice-barrier-coverage", "E"],
  ["metal-roof-panels", "E"],
  ["ridge-cap-fasteners", "E"],
  // spec-v224..v226 ASCE 7 structural design-loads batch
  ["rain-load-ponding", "E"], ["asce7-load-combinations", "E"], ["seismic-approximate-period", "E"], ["seismic-base-shear", "E"],
  // spec-v477 ELF vertical distribution
  ["seismic-vertical-distribution", "E"],
  ["seismic-overturning-moment", "E"], ["seismic-overturning-stability", "E"],
  // spec-v242..v244 IBC/IPC occupancy trio
  ["occupant-load", "E"], ["egress-capacity", "E"], ["plumbing-fixture-count", "E"], ["fixture-clearance-check", "B"], ["shower-compartment-check", "B"], ["accessible-toilet-compartment", "B"], ["vent-terminal-check", "B"], ["aav-install-check", "B"], ["grab-bar-layout", "B"], ["cleanout-layout", "B"], ["water-service-pressure-check", "B"],
  // spec-v245..v247 cast-in-place placing-and-curing trio
  ["shore-post-load", "E"], ["scaffold-mudsill-bearing", "E"], ["scaffold-leg-load", "E"], ["scaffold-takeoff", "E"], ["asphalt-spread-rate", "E"], ["pavement-milling-production", "E"], ["striping-paint-quantity", "E"], ["concrete-vibrator-spacing", "E"], ["formwork-tie-load", "E"], ["formwork-member-spacing", "E"], ["mass-concrete-temp-rise", "E"], ["concrete-washout-volume", "E"], ["shingle-nails", "E"], ["duct-metal-weight", "E"], ["duct-bank-concrete", "E"], ["duct-wrap-takeoff", "E"], ["duct-hanger-load", "E"], ["roof-underlayment-rolls", "E"], ["membrane-roof-takeoff", "E"], ["membrane-fastener-takeoff", "E"], ["roof-ballast-weight", "E"], ["tapered-roof-insulation", "E"], ["sheathing-takeoff", "E"], ["construction-adhesive-tubes", "E"], ["sill-plate-anchor-count", "E"], ["metal-stud-takeoff", "E"], ["suspended-ceiling-grid", "E"], ["masonry-control-joint-layout", "E"], ["dumpster-count", "E"], ["sealant-joint-yield", "E"], ["self-leveler-bags", "E"], ["carpet-takeoff", "E"], ["carpet-seam-layout", "E"], ["sfrm-takeoff", "E"], ["spray-foam-board-feet", "E"], ["metal-deck-takeoff", "E"], ["rebar-tie-wire", "E"], ["anchor-epoxy-volume", "E"], ["baseplate-grout-volume", "E"], ["baluster-picket-count", "E"], ["traffic-taper-length", "E"], ["advance-warning-sign-spacing", "E"], ["siding-takeoff", "E"], ["siding-course-layout", "E"], ["stucco-coverage", "E"], ["vapor-barrier-rolls", "E"], ["concrete-sawcut-footage", "E"], ["foundation-waterproofing-takeoff", "E"], ["drainage-board-takeoff", "E"], ["curing-compound-coverage", "E"], ["concrete-isolation-joint", "E"], ["concrete-stair-volume", "E"], ["slab-dowel-schedule", "E"], ["joist-hanger-count", "E"], ["drywall-fastener-takeoff", "E"], ["glass-vacuum-lift", "E"], ["polymeric-sand-bags", "E"], ["rigid-foam-board-count", "E"], ["roof-insulation-fasteners", "E"], ["housewrap-rolls", "E"], ["chain-link-fence-takeoff", "E"], ["curb-gutter-volume", "E"], ["rebar-chair-count", "E"], ["concrete-evaporation-rate", "E"], ["concrete-strength-gain", "E"],
  // spec-v476 maturity method
  ["concrete-maturity", "E"],
  ["rebar-weight-takeoff", "E"], ["ready-mix-concrete-order", "E"],
  ["insulation-batt-coverage", "E"], ["trim-linear-footage", "E"],
  // spec-v251..v253 IBC plan-review trio
  ["allowable-area", "E"], ["egress-travel-distance", "E"], ["exterior-opening-protection", "E"],
  // spec-v263..v265 NDS sawn-lumber design trio
  ["wood-beam-bending", "E"], ["wood-beam-shear", "E"], ["wood-beam-compression-notch", "E"], ["wood-bolt-connection", "E"],
  // spec-v254..v256 + v266..v268 AISC 360 steel member + connection trio (calc-steel.js)
  ["steel-beam-flexure", "E"], ["required-section-modulus", "E"], ["shear-flow-connector-spacing", "E"], ["steel-beam-shear", "E"], ["steel-column-capacity", "E"],
  ["bolt-group-eccentric", "E"], ["bolt-shear-bearing", "E"], ["column-base-plate", "E"],
  ["shear-stud-strength", "E"], ["composite-beam-flexure", "E"], ["steel-camber", "E"], ["steel-inertia-for-deflection", "E"],
  ["steel-floor-vibration", "E"],
  ["steel-panel-zone-shear", "E"],
  ["steel-panel-zone-axial", "E"],
  ["bolt-prying-action", "E"],
  ["steel-doubler-plate", "E"],
  // spec-v257..v259 ACI 318-19 reinforced-concrete member trio (calc-concrete.js)
  ["rc-beam-flexure", "E"], ["rc-tbeam-flexure", "E"], ["rc-beam-shear", "E"], ["rc-development-length", "E"],
  ["concrete-torsion-threshold", "E"], ["glulam-volume-factor", "E"], ["masonry-anchor-bolt", "E"], ["masonry-anchor-embedment", "E"], ["masonry-anchor-shear", "E"],
  // spec-v260..v262 geotechnical foundation-and-earth-retaining trio (calc-geotech.js)
  ["soil-bearing-capacity", "E"], ["lateral-earth-pressure", "E"], ["at-rest-earth-pressure", "E"], ["submerged-earth-pressure", "E"], ["sloped-backfill-earth-pressure", "E"], ["slope-stability-seepage", "E"], ["coulomb-earth-pressure", "E"], ["seismic-earth-pressure", "E"], ["cohesive-earth-pressure", "E"], ["pole-embedment-depth", "E"], ["retaining-wall-stability", "E"],
  ["consolidation-time-rate", "E"], ["consolidation-degree", "E"], ["coefficient-of-consolidation", "E"], ["spt-bearing-capacity", "E"], ["spt-required-n60", "E"], ["liquefaction-screening", "E"], ["soil-vertical-effective-stress", "E"],
  // spec-v498 pile group efficiency (Converse-Labarre)
  ["pile-group-efficiency", "E"],
  ["pile-group-spacing-for-efficiency", "E"],
  // spec-v269..v271 TMS 402-16 reinforced-masonry member trio (calc-masonry.js)
  ["cmu-wall-flexure", "E"], ["cmu-shear-wall", "E"], ["cmu-wall-axial", "E"],
  ["masonry-prism-fm", "E"],
  ["masonry-wall-weight", "E"], ["brick-veneer-anchor-spacing", "E"], ["brick-veneer-weep-count", "E"], ["masonry-joint-reinforcement", "E"], ["masonry-lintel-loading", "E"], ["masonry-lintel-bearing", "E"], ["fireplace-flue-area", "E"], ["masonry-limited-access-zone", "E"],
  // spec-v272..v274 SDPWS wood lateral-force-resisting-system trio (calc-lateral.js)
  ["diaphragm-shear", "E"], ["shearwall-overturning", "E"], ["shearwall-deflection", "E"],
  ["diaphragm-collector-force", "E"],
  // spec-v119 equilibrium moisture content of wood (Group D)
  ["wood-emc", "D"],
  // spec-v136..v140 on-arrival water-loss bench (Group D)
  ["flood-cut-takeoff", "D"],
  ["ceiling-water-load", "D"],
  ["dehumidifier-derate", "D"],
  ["class-of-loss-screen", "D"],
  ["desiccant-airflow-sizing", "D"],
  // spec-v189..v198 water-damage restoration second/third pass (Group D)
  ["drying-balance", "D"],
  ["bound-water", "D"],
  ["disinfectant-dwell", "D"],
  ["carpet-restore-replace", "D"],
  ["category-deterioration", "D"],
  ["hydroxyl-sizing", "D"],
  ["cavity-drying-system", "D"],
  ["dry-time-projection", "D"],
  // spec-v141 + v146..v148 + v152..v154 fire & smoke restoration batch
  ["equipment-heat-load", "D"],
  ["char-depth-capacity", "D"],
  ["soot-cleaning-takeoff", "D"],
  ["ozone-shock-treatment", "D"],
  ["smoke-residue-method", "D"],
  ["thermal-fog-deodorization", "D"],
  ["contents-packout-inventory", "D"],
  // spec-v143 / v150 / v155 / v156 restoration novelty batch (Group D)
  ["surface-condensation-risk", "D"],
  ["spore-io-ratio", "D"],
  ["hardwood-floor-drying-mat", "D"],
  ["mold-cleaning-labor", "D"],
  // spec-v157..v162 steamfitting / pressure-piping / pipe-support bench (Group B)
  ["flash-steam-pct", "B"],
  ["steam-pipe-velocity", "B"], ["steam-pipe-capacity", "B"],
  ["steam-trap-sizing", "B"], ["steam-boiler-blowdown", "B"],
  ["boiler-horsepower", "B"], ["radiator-edr-output", "B"],
  ["steam-prv-napier", "B"], ["steam-prv-area-for-capacity", "B"],
  ["pipe-pressure-rating", "B"], ["asme-shell-thickness", "B"], ["asme-head-thickness", "B"],
  ["pipe-filled-support-load", "B"],
  ["hanger-rod-sizing", "B"],
  // spec-v199 radiant (calc-plumbing.js); spec-v200..v203 pipefit (calc-pipefit.js)
  ["radiant-loop-sizing", "B"],
  ["condensate-return-sizing", "B"],
  ["branch-saddle-cutback", "B"],
  ["reducer-offset", "B"],
  ["flange-rating", "B"],
  // spec-v204..v205 pipefit process-piping (calc-pipefit.js); spec-v206 med-gas (calc-gas.js)
  ["branch-reinforcement", "B"],
  ["expansion-guide-spacing", "B"],
  ["medgas-demand", "B"],
  // spec-v165..v178 electrician batch (11 tiles; v166/v171/v173 cut as duplicates)
  ["buck-boost-sizing", "A"], ["wireway-fill", "A"], ["rooftop-temp-adder", "A"], ["working-space-110-26", "A"],
  ["range-demand-220-55", "A"], ["dryer-demand-220-54", "A"], ["neutral-demand-220-61", "A"],
  ["motor-unbalance-derate", "A"], ["point-illuminance", "A"], ["luminaire-height-for-illuminance", "A"], ["point-method-required-candela", "A"],
  ["lighting-light-loss-factor", "A"], ["lighting-uniformity-ratio", "A"], ["egress-lighting-check", "A"],
  ["burial-depth-300-5", "A"], ["support-spacing", "A"],
  // spec-v179..v187 electrician second-pass batch (9 tiles)
  ["motor-branch-protection", "A"], ["commercial-lighting-load", "A"],
  ["noncoincident-load", "A"], ["pv-circuit-ampacity", "A"],
  // spec-v221..v223 PV system-design batch
  ["pv-energy-yield", "A"], ["pv-array-sizing", "A"], ["pv-row-spacing", "A"], ["pv-row-shade-angle", "A"], ["pv-inverter-ratio", "A"], ["pv-rail-clamp-takeoff", "A"], ["pv-ballast-weight", "A"],
  ["pv-cell-temperature-power", "A"], ["pv-max-ambient-for-power", "A"], ["pv-performance-ratio", "A"], ["pv-string-fusing", "A"],
  // spec-v236..v238 grid-tied battery-economics batch
  ["battery-tou-arbitrage", "A"], ["battery-peak-shaving", "A"], ["battery-c-rate", "A"],
  // spec-v230..v232 electrical energy-cost-savings batch
  ["vfd-energy-savings", "A"], ["lighting-retrofit-savings", "A"], ["power-factor-billing-savings", "A"],
  ["transformer-k-factor", "A"], ["motor-capacitor-max", "A"],
  ["bends-between-pulls", "A"], ["shock-approach-boundary", "A"],
  ["conduit-jam-ratio", "A"],
  ["motor-efficiency-upgrade-savings", "A"], ["transformer-loading-efficiency", "A"], ["economic-conductor-sizing", "A"],
  // spec-v487 generator fuel runtime and backup duration (Group A)
  ["generator-fuel-runtime", "A"],
  // spec-v494 transformer voltage regulation from %R and %X
  ["transformer-voltage-regulation", "A"],
  ["transformer-turns-ratio", "A"],
  // spec-v495 capacitor discharge time and bleed resistor
  ["capacitor-discharge-time", "A"],
  // spec-v496 asymmetrical and peak fault current from X/R
  ["asymmetrical-fault-xr", "A"],
  // spec-v518 battery room hydrogen ventilation (IEEE 1635)
  ["battery-hydrogen-vent", "A"], ["battery-vent-max-current", "A"],
  // spec-v520 transformer inrush coordination point
  ["transformer-inrush-point", "A"],
  ["termination-temp-ampacity", "A"],
  ["ada-ramp-slope", "E"], ["accessible-parking-count", "E"], ["sign-character-height", "E"], ["reach-range", "E"], ["protruding-object-check", "E"], ["accessible-route-width", "E"], ["door-clear-width", "E"], ["floor-level-change", "E"], ["turning-clear-floor-space", "E"], ["handrail-geometry", "E"], ["knee-toe-clearance", "E"], ["flood-opening-area", "E"], ["ada-stair-check", "E"], ["tactile-sign-mounting", "E"], ["drinking-fountain-check", "E"], ["accessible-shower-check", "E"], ["substantial-improvement-check", "E"], ["accessible-parking-geometry", "E"], ["water-closet-location", "E"], ["lavatory-tub-clearance", "E"], ["ramp-detail-check", "E"],
  ["pool-bonding-680-26", "A"],
  // spec-v1563..v1570 steam plant and commercial laundry band
  ["laundry-washer-turns", "G"],
  ["laundry-cost-per-pound", "G"],
  ["laundry-dryer-evaporation", "G"],
  ["blowdown-heat-recovery", "C"],
  ["deaerator-steam-demand", "C"],
  ["saturated-steam-properties", "C"],
  ["safety-valve-capacity", "C"],
  ["fuel-oil-atomizing-viscosity", "C"],
  // spec-v1450..v1460 overhead line and distribution band
  ["ruling-span", "A"],
  ["conductor-sag-at-temperature", "A"],
  ["conductor-blowout", "A"],
  ["conductor-uplift-check", "A"],
  ["line-ground-clearance-nesc", "A"],
  ["pole-class-groundline-moment", "A"],
  ["guy-anchor-holding-capacity", "A"],
  ["transverse-wind-load-conductor", "A"],
  ["nesc-district-loading", "A"],
  ["conductor-creep-elongation", "A"],
  ["sagging-return-wave", "A"],
  // spec-v1640..v1647 marine and aviation band
  ["metacentric-height", "K"],
  ["free-surface-moment", "K"],
  ["marine-shaft-diameter", "K"],
  ["house-battery-alternator", "K"],
  ["travel-lift-sling-placement", "K"],
  ["dock-piling-lateral", "K"],
  ["control-cable-tension", "K"],
  ["propeller-track-balance", "K"],
  ["aviation-fuel-weight", "K"],
  ["horizon-distance", "K"],
  ["spray-transfer-efficiency", "K"],
  ["adhesive-bond-area", "K"],
  ["refractory-shell-temperature", "C"],
  ["flat-surface-heat-loss", "C"],
  ["glycol-fluid-factor", "C"],
  ["cryogenic-boiloff", "C"],
  ["gaussian-dispersion-screen", "G"],
  ["noise-barrier-insertion-loss", "G"],
  ["community-noise-ldn", "G"],
  ["odor-dilution-threshold", "G"],
  ["duct-bank-ampacity-derate", "A"],
  ["ground-loop-flow-antifreeze", "C"],
  // spec-v1717..v1726 air quality band (new calc-airquality.js)
  ["stack-emission-pte", "G"],
  ["opacity-six-minute", "G"],
  ["baghouse-cleaning-interval", "G"],
  ["scrubber-lg-ratio", "G"],
  ["thermal-oxidizer-residence", "G"],
  ["coating-voc-compliance", "G"],
  ["spcc-containment-volume", "G"],
  ["esp-deutsch-efficiency", "G"],
  ["carbon-bed-life", "G"],
  ["plume-rise-briggs", "G"],
  // spec-v1495..v1504 building performance and envelope diagnostics band
  ["effective-leakage-area", "C"],
  ["building-tightness-limit", "C"],
  ["ventilation-rate-procedure", "C"],
  ["zonal-pressure-diagnostics", "C"],
  ["zonal-add-a-hole", "C"],
  ["caz-depressurization-limit", "C"],
  ["stack-effect-npp", "C"],
  ["bill-disaggregation", "C"],
  ["continuous-insulation-ratio", "C"],
  // spec-v1705..v1716 plastics processing and foundry band
  ["injection-clamp-tonnage", "G"],
  ["shot-size-residence-time", "G"],
  ["injection-cooling-time", "G"],
  ["mold-shrinkage-dimension", "G"],
  ["extrusion-output-rate", "G"],
  ["thermoforming-draw-ratio", "G"],
  ["hdpe-fusion-pressure-time", "G"],
  ["thermoplastic-temperature-derate", "B"],
  ["casting-pour-yield", "G"],
  ["riser-modulus-feeding", "G"],
  ["riser-feeding-distance", "G"],
  ["sand-permeability-vent", "G"],
  ["melt-furnace-energy", "G"],
  // spec-v1664..v1674 NDT and heat treatment band
  ["weld-visual-acceptance", "E"],
  ["ut-thickness-velocity", "E"],
  ["rt-exposure-time", "E"],
  ["rt-restricted-area", "E"],
  ["mt-yoke-coil-amperage", "E"],
  ["pt-dwell-development", "E"],
  ["hardness-tensile-conversion", "E"],
  ["carburizing-case-depth", "E"],
  ["jominy-quench-severity", "E"],
  ["tempering-temperature", "E"],
  ["pwht-holding-time", "E"],
  // spec-v1731..v1736 industrial hygiene band
  ["dilution-ventilation-solvent", "G"],
  ["respirator-cartridge-life", "G"],
  ["arc-rated-clothing-selection", "G"],
  ["fixed-ladder-fall-protection", "G"],
  ["retrieval-winch-force", "G"],
  // spec-v1588..v1590, v1605..v1607 water systems band
  ["step-drawdown-efficiency", "M"],
  ["well-casing-purge-volume", "M"],
  ["constant-pressure-well-vfd", "M"],
  ["wet-well-cycle-time", "M"],
  ["main-flushing-volume", "M"],
  ["pressure-zone-hgl", "M"],
  // spec-v1701..v1704 pool and spa service band
  ["pool-cover-evaporation", "M"],
  ["pool-pump-speed-savings", "M"],
  ["pool-heat-pump-capacity", "M"],
  ["spa-drain-interval", "M"],
  ["pool-evaporation-rate", "M"],
  // spec-v1745..v1749 containment band
  ["radon-fan-static", "B"],
  ["sub-slab-suction-field", "B"],
  ["acid-waste-neutralization", "B"],
  ["fume-hood-face-velocity", "C"],
  ["lab-containment-pressure", "C"],
  // spec-v1622..v1631 HVAC test-and-balance and hydronic systems band
  ["flow-hood-correction", "C"],
  ["grille-neck-nc", "C"], ["duct-breakout-noise", "C"], ["silencer-insertion-loss", "C"],
  ["mechanical-room-nc", "C"], ["rooftop-curb-uplift", "C"],
  ["fan-system-effect", "C"],
  ["proportional-balance-ratio", "C"],
  ["pump-impeller-trim", "C"],
  ["coil-capacity-verification", "C"],
  ["valve-actuator-close-off", "C"],
  ["chiller-staging-point", "C"],
  ["variable-primary-bypass", "C"],
  ["louver-free-area", "C"],
  ["plenum-return-drop", "C"],
  // spec-v1524..v1533 oil, gas and pipeline band (new calc-oilgas.js)
  ["pipeline-mao-barlow", "E"],
  ["gas-pipeline-flow", "E"],
  ["gas-z-factor", "E"],
  ["liquid-pipeline-station-spacing", "E"],
  ["pig-batch-volume", "E"],
  ["cathodic-anode-count-life", "E"],
  ["corroded-pipe-b31g", "E"],
  ["tank-strapping-volume", "B"], ["tank-vent-api-2000", "B"], ["separator-retention-sizing", "B"],
  ["flare-radiation-distance", "B"], ["well-decline-reserves", "E"],
  ["casing-cement-volume", "E"],
  ["mud-hydrostatic-pressure", "E"],
  ["kill-mud-weight", "E"],
  ["kick-tolerance", "E"],
  ["annular-velocity-cleaning", "E"],
  ["cuttings-slip-velocity", "E"],
  // spec-v1484..v1494 industrial refrigeration band (new calc-refrigeration.js)
  ["ammonia-charge-inventory", "C"],
  ["two-stage-interstage-pressure", "C"],
  ["refrigerated-case-load", "C"],
  ["freezer-underfloor-heat", "C"],
  ["condenser-td-head-pressure", "C"],
  ["receiver-pumpdown-capacity", "C"],
  ["secondary-glycol-loop", "C"],
  ["co2-transcritical-pressure", "C"],
  ["refrigeration-relief-capacity", "C"],
  ["machinery-room-ventilation", "C"],
  // spec-v1696..v1700, v1691..v1693 arboriculture and abatement band
  ["crown-reduction-leaf-area", "L"],
  ["root-ball-size-weight", "L"],
  ["tree-cabling-rating", "L"],
  ["stump-grinding-volume", "L"],
  ["soil-volume-for-canopy", "L"],
  ["abatement-waste-containers", "D"],
  ["lead-dust-clearance", "D"],
  ["silica-ventilation-screen", "D"],
  // spec-v1738..v1744, v1637..v1639 groundwater, survey, and kitchen band
  ["seepage-travel-time", "E"],
  ["well-point-spacing", "E"],
  ["water-quality-volume", "E"],
  ["drone-gsd-overlap", "E"],
  ["lidar-point-density", "E"],
  ["rtk-error-budget", "E"],
  ["mass-haul-overhaul", "E"],
  ["grease-duct-cleaning-interval", "O"],
  ["walk-in-door-infiltration", "O"],
  ["kitchen-makeup-air-deficit", "O"],
  // spec-v1679, v1681..v1689 sheet metal, masonry, and scaffold band
  ["square-to-round-development", "E"],
  ["standing-seam-takeoff", "E"],
  ["metal-roof-thermal-movement", "E"],
  ["mortar-batch-c270", "E"],
  ["grout-lift-pour-height", "E"],
  ["masonry-cleaning-dilution", "E"],
  ["scaffold-tie-spacing", "E"],
  ["mast-climber-platform-load", "E"],
  ["suspended-scaffold-counterweight", "E"],
  ["shoring-reshoring-load", "E"],
  // spec-v1617..v1621 concrete placement and tilt-up; v1546..v1549 rail logistics
  ["concrete-pump-line-pressure", "E"],
  ["boom-pump-reach", "E"],
  ["post-tension-elongation", "E"],
  ["tilt-up-lift-stress", "E"],
  ["tilt-up-brace-load", "E"],
  ["railcar-load-limit", "J"],
  ["tonnage-rating-grade", "J"],
  ["train-resistance-davis", "J"],
  ["train-brake-reduction", "J"],
  ["clearance-plate-envelope", "J"],
  // spec-v1610..v1615 traffic, work zone, and pavement band
  ["skip-line-layout", "E"],
  ["speed-hump-geometry", "E"],
  ["intersection-sight-triangle", "E"],
  ["pavement-structural-number", "E"],
  ["subgrade-cbr-thickness", "E"],
  ["esal-traffic-loading", "E"],
  // spec-v1461..v1467 second overhead line and distribution band
  ["transformer-diversity-loading", "A"],
  ["capacitor-bank-voltage-rise", "A"],
  ["regulator-tap-bandwidth", "A"],
  ["recloser-fuse-coordination", "A"],
  ["feeder-loss-load-factor", "A"],
  ["meter-ct-pt-multiplier", "A"],
  ["counterpoise-resistance", "A"],
  // spec-v1469..v1477 millwright alignment, vibration, and balance band
  ["shaft-alignment-rim-face", "K"],
  ["shaft-alignment-reverse-dial", "K"],
  ["alignment-thermal-growth", "K"],
  ["soft-foot-correction", "K"],
  ["coupling-alignment-tolerance", "K"],
  ["vibration-severity-zone", "K"],
  ["vibration-forcing-frequencies", "K"],
  ["bearing-defect-frequencies", "K"],
  ["single-plane-field-balance", "K"],
  // spec-v1478..v1483 millwright drive and compressed-air band
  ["roller-chain-wear-elongation", "K"],
  ["gear-reducer-service-factor", "K"],
  ["air-compressor-cfm-sizing", "K"],
  ["air-dryer-sizing", "K"],
  ["compressed-air-condensate", "K"],
  ["receiver-pump-up-time", "K"],
  ["vacuum-evacuation-time", "K"],
  ["shaft-critical-speed-rayleigh", "K"],
  // spec-v1824..v1827 metal finishing and galvanizing band
  ["galvanize-coating-weight", "G"],
  ["pretreatment-bath-dragout", "G"],
  ["galvanize-kettle-throughput", "G"],
  ["phosphate-coating-weight", "G"],
  // spec-v1845..v1850 snow and ice management band
  ["salt-application-rate", "G"],
  ["brine-batch-salinity", "G"],
  ["plow-route-cycle-time", "J"],
  ["snow-stacking-area", "G"],
  ["ice-melt-working-temperature", "G"],
  ["walkway-clearing-productivity", "G"],
  // spec-v1818..v1823 building automation and controls band
  ["transmitter-span-scaling", "A"],
  ["deadband-cycling-rate", "C"],
  ["trend-log-storage", "C"],
  ["mstp-segment-loading", "C"],
  ["damper-actuator-torque", "C"],
  ["loop-error-stackup", "A"],
  // spec-v1837..v1844 fiber-optic outside plant
  ["otdr-event-distance", "A"],
  ["chromatic-dispersion-reach", "A"],
  ["fiber-slack-storage", "A"],
  ["pon-split-loss-budget", "A"],
  ["fiber-strand-count-planning", "A"],
  ["optical-return-loss", "A"],
  ["cable-jetting-distance", "A"],
  ["splice-loss-mismatch", "A"],
  // spec-v1800..v1808 data-center and mission-critical facilities
  ["datacenter-pue", "A"],
  ["rack-power-density-airflow", "C"],
  ["ups-module-redundancy", "A"],
  ["crac-sensible-derate", "C"],
  ["containment-bypass-airflow", "C"],
  ["pdu-branch-loading", "A"],
  ["chilled-water-ride-through", "C"],
  ["server-inlet-envelope", "C"],
  ["raised-floor-tile-airflow", "C"],
  // spec-v1809..v1817 warehouse racking and material handling
  ["pallet-rack-beam-capacity", "E"],
  ["rack-upright-capacity-derate", "E"],
  ["rack-base-plate-anchorage", "E"],
  ["rack-flue-space", "E"],
  ["stacking-aisle-width", "J"],
  ["warehouse-cube-utilization", "J"],
  ["dock-leveler-slope", "J"],
  ["dock-door-count-throughput", "J"],
  ["order-pick-labor-standard", "J"],
  // spec-v1828..v1836 marine construction and dredging
  ["dredge-production-rate", "E"],
  ["slurry-critical-velocity", "E"],
  ["barge-draft-displacement", "K"],
  ["sheet-pile-penetration", "E"],
  ["pile-hammer-bearing", "E"],
  ["berthing-fender-energy", "E"],
  ["mooring-load-wind-current", "K"],
  ["pier-scour-depth", "E"],
  ["wave-height-fetch", "E"],
  // spec-v1789..v1799 solid waste, landfill, and transfer operations
  ["landfill-airspace-density", "M"],
  ["landfill-gas-generation", "M"],
  ["leachate-water-balance", "M"],
  ["daily-cover-volume", "M"],
  ["collection-route-productivity", "J"],
  ["transfer-station-throughput", "J"],
  ["lfg-flare-capacity", "G"],
  ["diversion-rate-contamination", "M"],
  ["landfill-settlement-airspace", "M"],
  ["collection-vehicle-payload", "J"],
  ["working-face-cell-lift", "M"],
  // spec-v1750..v1762 greenhouse and controlled-environment agriculture
  ["greenhouse-vent-area", "L"],
  ["fan-pad-evaporative-cooling", "L"],
  ["ppfd-daily-light-integral", "L"],
  ["grow-light-fixture-count", "L"],
  ["vapor-pressure-deficit", "L"],
  ["co2-enrichment-rate", "L"],
  ["shade-cloth-transmission", "L"],
  ["greenhouse-transpiration-water", "L"],
  ["thermal-screen-energy-saving", "C"],
  ["plug-tray-cell-count", "L"],
  ["substrate-container-volume", "L"],
  ["photoperiod-blackout-schedule", "L"],
  ["leaching-fraction-runoff-ec", "L"],
  // spec-v1763..v1775 cathodic protection and corrosion control
  ["anode-bed-resistance", "E"],
  ["cp-rectifier-sizing", "A"],
  ["pipeline-potential-attenuation", "E"],
  ["instant-off-ir-drop", "E"],
  ["coating-breakdown-factor", "E"],
  ["stray-current-bond", "E"],
  ["corrosion-rate-weight-loss", "G"],
  ["galvanic-area-ratio", "G"],
  ["tank-bottom-anode-layout", "E"],
  ["close-interval-survey-readings", "E"],
  ["ac-induced-voltage-pipeline", "E"],
  ["polarization-decay-criterion", "E"],
  ["coke-breeze-backfill", "E"],
  // spec-v1776..v1788 commercial brewing and distilling
  ["mash-strike-water", "O"],
  ["sparge-water-volume", "O"],
  ["brewhouse-efficiency", "O"],
  ["ibu-tinseth", "O"],
  ["beer-color-srm", "O"],
  ["yeast-pitch-rate", "O"],
  ["kettle-boil-off", "O"],
  ["carbonation-volumes-pressure", "O"],
  ["fermenter-glycol-load", "O"],
  ["proof-gallon-yield", "O"],
  ["packaging-yield-loss", "O"],
  ["mash-tun-grain-bed", "O"],
  ["dry-hop-beer-loss", "O"],
  // spec-v1879..v1887 disaster response emergency water and sanitation band.
  ["emergency-water-bleach-dose", "M"],
  ["boil-water-altitude", "M"],
  ["contact-time-baffling", "M"],
  ["rtcr-coliform-samples", "M"],
  ["solar-water-pump-sizing", "M"],
  ["first-flush-diverter", "M"],
  ["lift-station-outage-storage", "M"],
  ["osha-toilet-count", "G"],
  ["responder-camp-sanitation", "G"],
  // spec-v1888..v1896 disaster response emergency and temporary power band.
  ["generator-altitude-temp-derate", "A"],
  ["generator-part-load-fuel", "A"],
  ["generator-fleet-fuel-resupply", "J"],
  ["generator-droop-load-share", "A"],
  ["split-phase-leg-balance", "A"],
  ["critical-load-shed-tiers", "A"],
  ["mppt-controller-output-current", "A"],
  ["radio-site-duty-cycle-battery", "A"],
  ["generator-battery-hybrid-fuel", "A"],
  ["inverter-sizing", "A"],
  // spec-v1897..v1903 disaster response collapse shoring and rescue support band.
  ["collapse-floor-load", "E"],
  ["usr-vertical-shore-capacity", "E"],
  ["usr-crib-capacity", "E"],
  ["usr-raker-shore", "E"],
  ["picket-anchor-soil", "Z"],
  ["osha-timber-trench-shoring", "E"],
  ["relief-storage-floor-load", "G"],
  // spec-v1904..v1912 disaster response flood fight and storm damage band.
  ["sandbag-levee-quantity", "G"],
  ["emergency-earth-levee-section", "G"],
  ["flood-lateral-load", "E"],
  ["flood-debris-impact", "E"],
  ["flood-uplift-cover-slab", "E"],
  ["basement-flood-pumpdown", "D"],
  ["roof-snow-ice-weight", "E"],
  ["storm-panel-plywood", "E"],
  ["manufactured-home-anchor-count", "E"],
  // spec-v1913..v1917 disaster response debris management band.
  ["hurricane-debris-estimate", "E"],
  ["structure-debris-estimate", "E"],
  ["debris-management-site-sizing", "E"],
  ["debris-load-ticket", "J"],
  ["hazard-tree-stump-screen", "L"],
  // spec-v1918..v1922 disaster response relief logistics, shelter, and temporary housing band.
  ["relief-commodity-truckloads", "J"],
  ["pod-site-configuration", "J"],
  ["shelter-capacity-sanitation", "G"],
  ["safe-room-capacity", "E"],
  ["temp-housing-park-feeder-demand", "A"],
  // spec-v1923..v1925 disaster response buildings in an outage band.
  ["building-outage-cooldown", "C"],
  ["refrigeration-outage-holdover", "C"],
  ["pipe-freeze-time", "B"],
  // spec-v1977..v1978: NEC 210.52 receptacle counts (calc-electricalfield.js).
  ["wall-receptacle-count", "A"],
  ["countertop-receptacle-count", "A"],
  // spec-v1979..v1980: segment and concentric conduit bends (calc-fab.js, group A).
  ["conduit-segment-bend", "A"],
  ["conduit-concentric-bend", "A"],
  // spec-v1981: bathroom and kitchen exhaust fan sizing (calc-hvacservice.js).
  ["bath-exhaust-fan-sizing", "C"],
  ["range-hood-cfm", "C"],
  ["air-purifier-cadr", "C"],
  ["attic-insulation-r-value", "C"],
  ["ac-energy-use", "C"],
  // spec-v1982: safety glazing hazardous location check (calc-construction.js).
  ["safety-glazing-check", "E"],
  // spec-v1983: hearth extension size and thickness (calc-masonry.js).
  ["hearth-extension-check", "E"],
  // spec-v1984 and spec-v1992: chimney termination height and fireplace clearance (calc-masonry.js).
  ["chimney-termination-height", "E"],
  ["fireplace-clearance-check", "E"],
  // spec-v1985: truss and rafter uplift connector demand (calc-construction.js).
  ["truss-uplift-connector", "E"],
  // spec-v1986 and spec-v1987: foundation grade check (calc-construction.js) and tile layout (calc-finish.js).
  ["foundation-grade-slope-check", "E"],
  // spec-v1987: tile layout cut balance (calc-finish.js).
  ["tile-layout-cut-balance", "E"],
  // spec-v1988: tile substrate flatness and lippage (calc-finish.js).
  ["tile-flatness-lippage-check", "E"],
  // spec-v1989: shower pan mortar bed (calc-finish.js).
  ["shower-pan-mortar-bed", "E"],
  // spec-v1990: calcium chloride MVER (calc-finish.js).
  ["mver-calcium-chloride", "E"], ["shelf-load-capacity", "E"],
  // spec-v1991: work zone buffer space (calc-construction.js).
  ["work-zone-buffer-space", "E"],
  // spec-v1994: wood stud wall takeoff (calc-construction.js).
  ["wood-stud-wall-takeoff", "E"],
  // spec-v1995: lawn fertilizer product rate (calc-farmproduction.js).
  ["lawn-fertilizer-rate", "L"],
  ["lawn-seed-rate", "L"], ["weed-fabric-edging", "L"],
  ["lime-rate", "L"],
  ["firewood-for-heating", "L"],
  // spec-v1996: sensible heat of an airstream (calc-hvacairside.js).
  ["sensible-heat-airflow", "C"],
  // spec-v1997: appliance electricity use and cost (calc-electricalanalysis.js).
  ["appliance-energy-cost", "A"],
];


export const TILE_META = {};
for (const [id, group] of _TILES) {
  TILE_META[id] = {
    id,
    group,
    simplified: SIMPLIFIED.has(id),
    requires_field_meter: FIELD_METER.has(id),
    a11y_verified_on: A11Y,
  };
}

export function getTileMeta(id) {
  if (typeof id !== "string") return null;
  return TILE_META[id] || null;
}

export function listSimplifiedTiles() {
  return Object.keys(TILE_META)
    .filter((id) => TILE_META[id].simplified)
    .sort();
}

export function listFieldMeterTiles() {
  return Object.keys(TILE_META)
    .filter((id) => TILE_META[id].requires_field_meter)
    .sort();
}
