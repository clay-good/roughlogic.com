# Table number screen

Which numbers in the calculators' tables might have no test holding them. Screen run
on 2026-11-30 at commit `29c54a93d`.

**These are candidates, not bugs.** A listed number was changed and the fast tests for
its module still passed. A slower test may catch it, and the shipped value may be right.

## How it worked

1. Every number in every named constant table in `calc-*.js` was changed, one at a time,
   in a copy of the repository: 6,997 changes.
2. The tests that import the module were run. Tests that took over 2.5 seconds were left
   out, and 4,905 changes got past the rest.
3. A second round ran `bounds-fuzzer.test.js`, the most important of the tests left out.
   **It was stopped after 1,076 of those changes**, catching 85. Tables
   marked `*` finished that round. The others never faced it, so expect more false alarms.

Only the full unit suite settles a candidate. Apply all of one table's changes together:
if the suite passes, none of them is held; if it fails, at least one is.

## What is done

| Table | Result |
|---|---|
| All of `calc-accounting.js` | Fixed. The screen now catches all 210. On the old code, the full suite missed the changes it was given in the 2024 and 2026 Pub 15-T brackets, the self-employment tax table and the two Section 179 phase-outs. |
| `SWTR_GIARDIA_3LOG_FREECL` in `calc-water.js` | All 588 values match 40 CFR 141.74(b)(3) and are tested at every grid point. |
| `MUTCD_SIGN_SPACING_FT` in `calc-construction.js` | False alarm: `bounds-fuzzer.test.js` already holds all 12 distances. Reading its source did find a missing urban speed check, now fixed. |
| `UNITS` conversion factors in `calc-cross.js` | ~45 definitional conversion factors across length, area, volume, mass, force, energy, and the exact pressure/power anchors verified against the SI / US-customary definitions and held by `test/unit/unit-conversion-factors.test.js`, driving `convertUnit` (factor = convert 1 of the unit to the category base). Expected values are derived from first principles (ft = 12 in, acre = 43560 ft^2, gal = 231 in^3, lbf = lb x 9.80665, psi = lbf/in^2, hp = 550 ft-lbf/s, ...). The temperature-dependent column units (in_h2o, mm_hg, ...) and the pre-rounded flow / btu_h / ton_refrigeration factors are conventions or approximations, not exact definitions, so they are not asserted. The factors were correct; the survivors were untested. |
| `GSA_STANDARD_LODGING` in `calc-cross.js` | Verified against the primary source (GSA Per Diem Bulletin FTR 27-01, checked 2026-12-01): standard CONUS lodging is $110 for FY2026 and $113 for FY2027, effective 2026-10-01 -- both current and correct, and the rollover is live. Held by `test/unit/gsa-per-diem-standard.test.js`, driving `computePerDiem` for a standard-rate state across the effective date. This is an annual figure that goes stale; the test pins it and names the source. |
| `CHARGE_OZ_PER_FT` (refrigerant line charge) in `calc-refrigerant.js` -- STRUCTURAL INVARIANTS (not value-verified) | Charge is proportional to the line's cross-sectional area, so `test/unit/refrigerant-charge-invariants.test.js` pins that for every refrigerant the oz/ft charge strictly increases with line diameter and stays in (0, 3) oz/ft. Catches a transcription error that makes a larger line hold less, or a non-physical value, without claiming the absolute per-manufacturer figures. |
| `NMFC_DENSITY_BRACKETS` (NMFC Item 110 density scale) in `calc-trucking.js` | Value-verified: the density-to-class scale is the published NMFC Item 110 guideline (the 18 standard freight classes 50-500 and their density breakpoints), so all 36 values are authored from that scale and held by `test/unit/nmfc-density-class.test.js`, driving `computeFreightDensity` (`density_class`) with a 1 ft^3 carton at each bracket's density. The values were correct; the survivors were untested. (`_APPC` in `calc-usar.js` was examined and left: it is heterogeneous FEMA US&R shoring data -- numbers mixed with lumber-size strings and nested arrays -- with no clean single invariant.) |
| `SCRIBNER_DECIMAL_C` (Scribner Decimal C log rule) in `calc-agriculture.js` -- STRUCTURAL INVARIANTS (not value-verified) | 150 board-foot volumes by diameter inside bark and log length. Exact figures come from the published Scribner rule (not reproduced here), but `test/unit/scribner-table-invariants.test.js` pins the required two-way monotonicity on the exported table: a longer log of the same diameter, or a larger-diameter log of the same length, never scales to fewer board feet (and all volumes positive). Catches a transcription error without reproducing the log rule. |
| `WATER_DENSITY_F` (liquid-water density vs temperature) in `calc-plumbing.js` -- STRUCTURAL INVARIANTS + anchor | `test/unit/water-density-invariants.test.js` pins that temperature strictly increases, density strictly decreases (liquid water above ~39 F warms to lower density), and every value stays in the physical band 55-63 lb/ft^3, with the max anchored near the well-known 62.43 lb/ft^3 at 40 F. Catches a non-monotonic or out-of-band transcription error without reproducing a full steam table. |
| `SANITARY_BRANCH_STACK_MAX_DFU` and `SANITARY_BUILDING_DRAIN_MAX_DFU` (IPC Table 710.1) in `calc-plumbing.js` -- STRUCTURAL INVARIANTS (not value-verified) | The exact DFU capacities come from the IPC (not verifiable here), but their required shape is pinned by `test/unit/sanitary-dfu-table-invariants.test.js` on the exported tables: a larger pipe never carries fewer fixture units (every capacity column rises with size, null "no-limit" entries skipped), and a steeper building drain never carries fewer (DFU rises with slope). Catches a transcription error that makes a bigger pipe or steeper slope carry less; does not verify absolute DFU. |
| `PUMP_CURVES` (composite reference pump curves) in `calc-plumbing.js` -- STRUCTURAL INVARIANTS (not value-verified) | Composite reference centrifugal-pump H-Q curves (not a specific manufacturer). `test/unit/pump-curve-invariants.test.js` pins each curve's required shape on the exported table: flow strictly increasing, head non-increasing (head falls as flow rises), efficiency a fraction in [0,1] (it peaks, so bounded not monotonic). Catches a flow-order break, a head that rises with flow, or an efficiency out of range; does not verify absolute head/efficiency. |
| `BACKFLOW_CURVES` (manufacturer capacity charts) in `calc-plumbing.js` -- STRUCTURAL INVARIANTS (not value-verified) | The single largest screen survivor (178/190). Exact psi figures come from Watts and other manufacturer charts (not verifiable here), but every curve's required shape is pinned by `test/unit/backflow-curve-invariants.test.js` directly on the exported table: flow (x) strictly increases along each of the 16 curves, and pressure loss (y) is non-decreasing with flow. Catches a mis-keyed point that makes flow non-monotonic or a loss value that dips; does not verify absolute psi. |
| `ROOF_HORIZ_2027` (IPC 2027 roof storm-drain capacity) in `calc-drainage.js` -- STRUCTURAL INVARIANTS (not value-verified) | The exact gpm figures need the IPC (not freely verifiable here), but the table's physically required SHAPE is pinned by `test/unit/roof-drain-table-invariants.test.js`, driving `computeRoofDrainSizing`: capacity strictly increases with pipe size (the code's `_roofMonotonic` guard errors otherwise -- now exercised across every material and slope), the selected drain shrinks as slope steepens, and it grows from PVC to new to aged cast iron. This catches ordering-breaking transcription errors (e.g. a single-cell x1.25 that crosses the material ordering) without verifying the absolute values. This is the pattern for the remaining large empirical tables when the publisher is unavailable: pin the required monotonicity/ordering, and say plainly it is not a value check. |
| `_BAFFLING` (EPA SWTR Guidance Manual) in `calc-reliefwater.js` | The disinfection baffling factors (T10/T by basin condition: unbaffled 0.1, poor 0.3, average 0.5, superior 0.7, perfect 1.0) verified against the EPA SWTR Guidance Manual and held by `test/unit/epa-swtr-baffling-factors.test.js`, driving `computeContactTimeBaffling` (`baffling_factor`). The values were correct; the survivors were untested. |
| `_RTCR_TABLE` (EPA 40 CFR 141.857(b)) in `calc-reliefwater.js` | The Revised Total Coliform Rule routine-monitoring frequency table (community water systems: population served -> minimum samples per month, 33 bands) held by `test/unit/epa-rtcr-monitoring-table.test.js`, driving `computeRtcrColiformSamples` (`routine_samples_per_month`) at each band boundary. The eCFR page redirected to an unblock host from this environment, but the table's structure and representative bands (1001-2500 -> 2, 3301-4100 -> 4, 4101-4900 -> 5, ... , 3,960,001+ -> 480) were confirmed against 40 CFR 141.857(b) via accessible reproductions and the EPA RTCR guidance. The values were correct; the survivors were untested. |
| `_EV_BREAKER_SIZES` (NEC 240.6(A), 15-200 A) in `calc-solar.js` | The EV-charger standard breaker ladder verified against NEC 240.6(A) and held by `test/unit/ev-breaker-sizes.test.js`, driving `computeEvChargerLoad` (`recommended_breaker_a`) with a charger whose 125% continuous value lands mid-gap below each rung. The values were correct; the survivors were untested. (Also skipped on purpose: `GENERATOR_KW_STEPS` is a manufacturer-varying product ladder, and `LV_DC_TOLERANCE_TABLE` is mostly industry convention -- only its two ABYC E-11 values are a crisp standard.) |
| `_PPE_BANDS` (NFPA 70E arc-flash categories) in `calc-electrical.js` | The incident-energy thresholds (1.2 cal/cm^2 burn onset, then CAT 1-4 at 4/8/25/40 cal/cm^2) verified against NFPA 70E / Stoll and held by `test/unit/nfpa-70e-ppe-bands.test.js`. The Lee formula is linear in clearing time, so the test drives the incident energy just below and just above each threshold through `computeArcFlashScreen` and checks the assigned `ppe_band` flips at the right boundary. The values were correct; the survivors were untested. |
| `_MOTOR_OCPD_MULT` (NEC 430.52(C)(1)) and `NEMA_HP_DERATE_TABLE` (NEMA MG-1) in `calc-electrical.js` | The motor branch-device multipliers (inverse-time 250%, dual-element fuse 175%, nontime-delay fuse 300%, instantaneous-trip 800%) verified against NEC Table 430.52(C)(1), and the voltage-unbalance derating curve (2/5/12/18/25% at 1-5% imbalance) against NEMA MG-1; held by `test/unit/motor-protection-derate.test.js`, driving `computeMotorBranchProtection` (`multiplier`) and `computeVoltageImbalance` (`nema_hp_derate_pct`). The values were correct; the survivors were untested. |
| `_WORKING_SPACE_DEPTH` (NEC Table 110.26(A)(1)) in `calc-electrical.js` | The minimum working-space depths (ft) for all 3 voltage bands x 3 conditions verified against NEC Table 110.26(A)(1) and held by `test/unit/nec-110-26-working-space.test.js`, driving `computeWorkingSpace11026` (`depth_ft`). The values were correct; the survivors were untested. |
| `_BURIAL_COVER` (NEC Table 300.5) in `calc-electricalreferences.js` | The minimum burial cover (inches) for all 6 primary location rows x 5 wiring-method columns verified against NEC Table 300.5 and held by `test/unit/nec-300-5-burial-cover.test.js`, driving `computeBurialDepth3005` (`min_cover_in`). The legacy alias row "under 4in concrete in trench" (a back-compat duplicate of the exterior-slab row) is not separately asserted. The values were correct; the survivors were untested. |
| `POE_CLASSES` (IEEE 802.3af/at/bt) in `calc-electrical.js` | PSE output (15.4/30/60/90 W) and PD guaranteed power (12.95/25.5/51/71.3 W) for Types 1-4 verified against IEEE 802.3 and held by `test/unit/ieee-poe-classes.test.js`, driving `computePoEBudget` (`pse_W`, `pd_min_W`). The values were correct; the survivors were untested. (Also skipped on purpose: `SUPPORT_SPACING_TABLE` in `calc-service.js` holds plumbing-code hanger spacings that vary by code edition / IPC-vs-UPC, so they are not asserted without the code table.) |
| `_DRYER_DEMAND_FACTOR` (NEC 220.54) and `_COL_A_PCT` / `_COL_B_PCT` (NEC 220.55 Columns A/B) in `calc-service.js` | The household-dryer demand factors (1-11) and the range Column A/B percentages (n = 1-25 each) verified against NEC Tables 220.54/220.55 and held by `test/unit/nec-220-demand-factors.test.js`, driving `computeDryerDemand22054` (`demand_factor`) and `computeRangeDemand22055` (`column_pct`, via a sub-3.5 kW range for Column A and a 3.5-8.75 kW range for Column B). 61 values; all were correct, the survivors untested. |
| `_SC_CU_75` and `_SC_AL_75` (NEC Table 310.16, 75 C) in `calc-service.js` | The copper (12) and aluminum (10) 75 C ampacities used by the dwelling service-conductor sizing tool (310.12) verified against NEC Table 310.16 and held by `test/unit/nec-310-16-service-ampacity.test.js`, driving `computeServiceConductorSizing` (`size` + `size_ampacity_A`) with a required ampacity just below each row. The values were correct; the survivors were untested. (Also noted: `GEAR_TOOTH_SYSTEMS` in `calc-mechanic.js` holds Lewis form-factor FIT coefficients a/b that vary by source, not a crisp standard, so it is deliberately not held.) |
| `COLUMN_END_K` and `SCREW_THREAD_HALF_ANGLE` in `calc-machining.js` | The theoretical Euler effective-length factors (1.0/2.0/0.5/0.7) and thread half-angles (square 0, Acme 14.5, Unified 30 deg) verified against the standards and held by `test/unit/machining-column-thread-constants.test.js`, driving `computeEulerJohnsonColumn` (`effective_length_factor`) and `computePowerScrewTorque` (`thread_half_angle_deg`). The values were correct; the survivors were untested. |
| `_WIRE_ROPE_STD_DIA` in `calc-rigging.js` | The 14 standard wire-rope diameters (1/4" to 1-1/2", eighths and sixteenths) held by `test/unit/wire-rope-standard-diameters.test.js`, driving `computeWireRopeDiameterForWll` (`selected_diameter_in`) with a required WLL whose exact diameter lands mid-gap below each size. Diameters authored from their fractions. The values were correct; the survivors were untested. |
| `SHACKLE_DERATE` and `EYEBOLT_DERATE` (anchor points) in `calc-rigging.js` | The externally-standard Crosby/ASME angular-pull anchors -- shackle 100/70/50% and shoulder-eyebolt 100/30/25% at 0/45/90 deg -- verified and held by `test/unit/rigging-derate-anchors.test.js`, driving `computeShackleEyeboltWll` (`derate`). The eyebolt 15 deg (0.75) and 30 deg (0.53) points are the tile's own documented interpolation choices (no external standard) and are not asserted. The values were correct; the survivors were untested. |
| `KEG_SIZES_GAL` and `SANITIZER_BANDS` in `calc-kitchen.js` | US beer-keg volumes (half/quarter/sixth/full barrel) verified against the barrel definition (1 bbl = 31 gal) and the chlorine (50-100 ppm) and iodine (12.5-25 ppm) sanitizer bands against FDA Food Code 4-501.114; held by `test/unit/kitchen-standard-tables.test.js` via `computeKegYield` (`gallons`) and `computeKitchenSanitizerPpm` (`band_lo`/`band_hi`). The quat band (150-400 ppm) is EPA-label driven, not a fixed Food Code number, so it is pinned by nothing here. The values were correct; the survivors were untested. |
| `_NEC_310_16_CU_75C` (NEC Table 310.16, 75 C Cu) in `calc-solar.js` | The nine governing ampacities (6 AWG to 4/0, 65-230 A) verified against NEC Table 310.16 and held by `test/unit/nec-310-16-ampacity.test.js`, driving `computeEvChargerLoad` (a continuous load just below each ampacity selects that size; just above steps to the next). The four smaller values (14/12/10/8 AWG) are masked by the physics model `ampacityFromPhysics` and would need a dedicated ampacity consumer. The values were correct; the survivors were untested. |
| `HOS_PROFILES` (FMCSA 49 CFR 395.3/395.5) in `calc-trucking.js` | Drive, on-duty-window, weekly, and off-duty-reset limits for all four profiles verified against 49 CFR 395 and held by `test/unit/fmcsa-hos-profiles.test.js`, driving `computeHOS` (fresh-driver remaining hours pin the limits; an off-duty event at the reset threshold pins off_duty_reset_hr). `weekly_window_days` is not used by `computeHOS` (which takes weekly hours already used as input), so it is not held. The values were correct; the survivors were untested. |
| `GPA_LETTER_POINTS` (US 4.0 scale) and `Z_CRITICAL` (two-tailed critical z) in `calc-edu.js` | Verified against the standard US GPA scale and the standard normal distribution; held by `test/unit/edu-grade-stat-constants.test.js`, driving `computeGPA` (`unweighted_gpa`) and `computeConfidenceInterval` (`z_critical`). The values were correct; the survivors were untested. |
| `CONDUCTOR_AREAS_IN2` / `_THHN_AREAS_IN2` (NEC Chapter 9 Table 5) in `calc-electrical.js` | THHN/THWN (12 sizes) and XHHW (5 sizes) approximate areas verified against NEC Ch. 9 Table 5 and held by `test/unit/nec-conductor-areas.test.js`, driving `computeConduitFill` with a single conductor (`fill_in2` == its area). THHN and THWN share one table object. The values were correct; the survivors were untested. |
| `CONDUIT_AREAS_IN2` (NEC Chapter 9 Table 4) in `calc-electrical.js` | All 18 areas (EMT, PVC Sch 40, RMC x six trade sizes) verified against NEC Ch. 9 Table 4 and held by `test/unit/nec-conduit-areas.test.js`, driving `computeConduitFill` (`conduit_area_in2`). The values were correct; the survivors were untested. |
| `SCH40_DIMS_IN` (ASME B36.10M), `_COPPER_L_WALL_IN` (ASTM B88 Type L), `_SCH80_WALL_IN` (ASTM D1785 Sch 80 PVC) in `calc-plumbing.js` | Dimensions verified against the standards and held by `test/unit/pipe-dimension-tables.test.js`. The only compute consumer (`computeWaterHammerSurge`) exposes geometry as `d_over_t = (D-2t)/t`, a ratio, so the test pins the ratio per size and material path -- enough to catch the screen's single-literal mutations (changing D or t moves the ratio). The steel/copper/PVC paths together exercise the steel OD+wall, Type L copper wall, Sch 80 PVC wall, and nominal CTS OD. |
| `BOX_FILL_PER_CONDUCTOR_IN3` (NEC Table 314.16(B)) and `NEC_314_16A_BOX_IN3` (Table 314.16(A)) in `calc-electrical.js` | All 7 per-conductor volumes and 14 standard box volumes verified against the NEC and held by `test/unit/nec-314-16-box-fill.test.js`, driving `computeBoxFill` (`fill_in3` for a single conductor; `box_volume_in3` for each standard box). The values were correct; the survivors were untested. |
| `_J429_GRADES` (`calc-cross.js`) and `BOLT_PROOF_LOADS_PSI` (`calc-construction.js`) | SAE J429 / ASTM A325/A490 proof, yield and tensile strengths verified and held by `test/unit/bolt-grade-strength-tables.test.js`, driving `computeBoltProofLoad` (all 9 J429 stresses via the returned `at_in2`) and `computeBoltTorque` (proof psi via `F_lb`, including the diameter step-downs SAE_2>3/4 in -> 33 ksi and SAE_5/A325>1 in -> 74 ksi). A307's 36 ksi is a conventional working stress (no standard proof), pinned at the shipped value. |
| `STANDARD_SERVICE_AMPACITIES` and `STD_SERVICE_AMPACITIES` in `calc-electrical.js` | Every rung is a NEC 240.6(A) standard rating; now held by `test/unit/service-ampacity-ladders.test.js`, driving `computeServiceLoad` and `computeServiceLoadStandard`. `computeServiceLoad` floors the walk at 100 A (230.79(C)), so its 60 A entry is unreachable and not held. Its neighbor `_NEC_310_16_CU_75C` is now held for its 9 governing values -- see the row below. |
| `NEMA_HP_SIZES` (NEMA MG-1) in `calc-hvac.js` and `TRANSFORMER_KVA_STEPS` / `_1PH` (ANSI/IEEE C57.12) in `calc-electrical.js` | All rungs verified against the standard series and now held by `test/unit/standard-equipment-series.test.js`, driving `computeFanMotorBhp` (`next_nema_hp`) and `computeTransformerKvaSizing` (`recommended_kVA`). Noted while here: the single-phase kVA series starts at 5 kVA in `standard-sizes.js` but at 10 in `TRANSFORMER_KVA_STEPS_1PH`, so the two transformer tools can recommend a different smallest single-phase size -- a pre-existing floor, left unchanged. |
| `_V430_REBAR_UNIT_WT` and `_REBAR_DB_IN` (ASTM A615, second consumer set) in `calc-construction.js` | Unit weights (incl. the large #14 = 7.65 and #18 = 13.60 bars the schedule table omits) and bar diameters verified against ASTM A615 and held by `test/unit/rebar-takeoff-tables.test.js`, driving `computeRebarWeightTakeoff` (`unit_wt`) and `computeRebarLapSplice` (`db`). The values were correct; the survivors were untested. |
| `REBAR_UNIT_WEIGHTS` and `REBAR_BAR_DIAMETERS_IN` (ASTM A615) in `calc-construction.js` | All 9 unit weights and 9 bar diameters verified against ASTM A615 and now held by `test/unit/rebar-astm-a615-table.test.js`, driving `computeRebarSchedule` (unit weight via a 1 ft bar; diameter via the 90-degree bend allowance). The values were correct; the survivors were untested. |
| `_AWG_CIRCULAR_MILS` (ASTM B258 / NEC Ch. 9 Table 8) in `calc-mechanic.js` | All 14 circular-mil areas verified against the standard and now held by `test/unit/awg-circular-mils-table.test.js`, driving `computeAbycDcWire` (which returns the exact area as `awg_cm`) at every rung and threshold. The same AWG areas in `calc-electrical.js` `_STD_SIZE_CMILS` are reached only through ordering comparisons, not exact-value outputs, so they are covered by the shared values here rather than a separate electrical test. |
| `MOTOR_FLA_TABLE` (NEC Table 430.248 single-phase / 430.250 three-phase) in `calc-electrical.js` | All 27 cells verified against the NEC and now held by `test/unit/nec-motor-fla-table.test.js`, which drives every (hp, voltage, phase) cell through `computeMotorFLA`. The values were correct; the 20 survivors were untested. |
| `EGC_TABLE_AWG` (NEC Table 250.122) and `_GEC_250_66` (NEC Table 250.66) in `calc-electrical.js` | All values verified against the NEC and now held at every row and threshold by `test/unit/nec-grounding-tables.test.js`, driving `computeEGCSize` and `computeGroundingElectrodeConductor`. The copper- and aluminum-service columns that the compute function actually reads are pinned; each table's two unused cross-columns (copper-row `al`, aluminum-row `cu`) are dead reference fields no code path reads. The tables were correct; the screen's survivors (EGC 8/11, GEC 12/12) were simply untested. |
| The NEC 240.6(A) standard-rating ladder (7 copies: `_STD_OCPD_240_6`/`_STD_FUSE_240_6` in `calc-electrical.js`, `_OCPD_STANDARD_SIZES` in `calc-motor.js`, `_CLO_STD_240_6` in `calc-feeder.js`, `_STD_OCPD_240_6` + `_V941_STD_OCPD` in `calc-electricalfield.js`, `_PV_STD_OCPD_A` in `calc-solar.js`) | All values verified against NEC 240.6(A) and now held at every rung by `test/unit/nec-240-6-ocpd-ladder.test.js`, which drives each copy's public compute function across the whole ladder and compares to a list authored from the standard. The copies were correct; the screen's 20-37 survivors per copy were untested high rungs, now all pinned. Still open: `_V26_STD_OCPD` in `calc-feeder.js` (reached only through 450.3 transformer math). |

## What to do next

**Status (2026-12-01):** a holding-test pass closed out the crisp, independently
verifiable standard tables -- ~30 tables across NEC, IEEE, NEMA, NFPA 70E, ASTM,
ASME, FMCSA, FDA Food Code, GSA and the SI/US-customary unit definitions (see the
"What is done" rows above). Every one was already correct; no wrong values were
found, which is strong evidence the reference data is well maintained. Each test
authors its expected values from the standard (never the code) and was
mutation-checked (change a literal -> the test fails; restore -> it passes).

What is deliberately **not** held, and why, so a later pass does not waste effort:
- **Fit-coefficient / convention / manufacturer-varying tables** -- author only
  from a crisp published standard, never the code. Skipped: `GEAR_TOOTH_SYSTEMS`
  (Lewis form-factor a/b fits), `SUPPORT_SPACING_TABLE` (plumbing hanger spacing,
  varies by code edition and IPC-vs-UPC), `GENERATOR_KW_STEPS` (manufacturer
  ladder), `LV_DC_TOLERANCE_TABLE` (mostly industry practice; only its two ABYC
  E-11 values are a standard), `_COAX_DEFAULT_LOSS` / `_BATTERY_STANDARD_AH`
  (manufacturer), `CABLE_BEND_RADIUS_TABLE` (Southwire/AFC/Belden/Corning).
- **UI-prefill-only tables** that no compute function reads, so a holding test has
  nothing to drive: `_FIBER_DEFAULT_ATT` (and its 850 nm MMF value, 3.0 vs 3.5
  dB/km, is edition-dependent between TIA-568.3-D and -E -- confirm against the
  standard text, not a bug).
- **Large empirical tables** (`BACKFLOW_CURVES`, `ROOF_HORIZ_2027`, `TR55_*`,
  `REFRIGERANTS`, `_ADPI_TABLE`, `SCRIBNER_*`, `NMFC_DENSITY_BRACKETS`, ...) whose
  canonical values need a primary source that is paid or refuses scripted fetch.
  These are the remaining bulk of the screen's survivors.

1. Start with tables where a wrong value could hurt someone and a free primary source
   exists. **Compare the values with the publisher.** A test that copies the code's own
   numbers verifies nothing.
2. Run the table through the second round, then the full suite, before calling it a gap.
3. After adding tests, change each number again. That is how the chlorine test was found
   to miss its lowest residual step: values at or below it all read the first row.

Two tables still need a source:

- **`NIOSH_FM_TABLE`** (`calc-cross.js`): the CDC links tried had no readable text or
  returned a 404. OSHA's Technical Manual prints it as Table VII:1-1, but the site
  refused a scripted request (403), so a person should read it.
- **`_R507_6_CANTILEVER`** (`calc-construction.js`, IRC Table R507.6): the ICC site
  refuses automated requests, so a person should read it.

## Candidates by module

4,147 changes in 310 tables, each shown as `candidates/numbers in table`.
Some tables are not trade data (unit conversions, for example), so check what each one
feeds. `*` means the table finished the second round.


- **calc-plumbing.js** (590): `BACKFLOW_CURVES` 178/190, `SANITARY_BRANCH_STACK_MAX_DFU` 45/52, `PUMP_CURVES` 36/42, `SANITARY_BUILDING_DRAIN_MAX_DFU` 35/36, `WATER_DENSITY_F` 26/32, `PIPE_SIZING_RESIDENTIAL_PRESETS` 24/24, `WSFU_FLUSH_VALVE` 20/30, `WATER_DENSITY_C` 20/26, `RECIRC_LOSS_U` 19/20, `GLYCOL_FREEZE_CURVES` 17/28, `THERMAL_EXPANSION_COEFFICIENTS` 14/21, `SCH40_DIMS_IN` 14/16, `FRICTION_ID_BY_MATERIAL` 14/18, `_V26_PIPE_ID_IN` 12/24, `RECIRC_PUMP_LADDER_HP` 12/12, `GLYCOL_CP_DROP_PCT` 12/16, `WSFU_FLUSH_TANK` 9/32, `WATER_DENSITY_LB_FT3` 9/24, `FIXTURE_UNITS` 9/18, `_NOMINAL_IN` 7/8, `_COPPER_L_WALL_IN` 7/8, `_V26_VELOCITY_CEILING` 6/8, `_SCH80_WALL_IN` 6/8, `TANKLESS_INLET_F_BY_ZONE` 6/7, `SANITARY_DFU_VALUES` 5/15, `RUNOFF_COEFFICIENTS` 4/10, `HAZEN_C` 4/6, `FLUID_PROPERTIES` 4/6, `EXPANSION_TANK_SIZES_GAL` 4/5, `PIPE_ELASTIC_PROPERTIES` 3/6, `PDI_WH_ARRESTOR_SIZES` 3/6, `WHA_SYSTEM_PRESSURE_PRESETS` 2/3, `TRAP_PRIMER_DRAINS_PER_UNIT` 2/4, `WATER_HEATER_EFFICIENCY` 1/3, `TRAP_ARM_MAX_FT` 1/5
- **calc-drainage.js** (354): `ROOF_HORIZ_2027` 118/135, `TR55_QU_COEFFS` 92/100, `ROOF_HORIZ_TABLE` 37/45*, `_BOX_CULVERT_INLET` 25/30, `_CULVERT_INLET` 20/30, `ROOF_LEADER_2027` 20/20, `ROOF_LEADER_TABLE` 10/20*, `TR55_STORAGE_COEFFS` 8/16, `TR55_FP_TABLE` 7/10, `_CULVERT_OUTLET_KE` 4/7, `_BOX_OUTLET_KE` 4/6, `MANNING_ROUGHNESS` 4/6, `ROOF_SLOPE_COL` 3/4, `_IPC_712_4_2_MIN_GPM` 2/3
- **calc-construction.js** (342): `_R507_6_CANTILEVER` 74/80*, `APA_SPAN_RATINGS` 48/51*, `SFM_TABLE` 38/42*, `_V15C_LEDGER_BY_LOAD` 25/28*, `ACI_211_W_C` 18/23*, `BLAST_NOZZLE` 13/18*, `_R507_LEDGER_MAX_OC` 9/14*, `WIND_GUST_EXPOSURE` 7/15*, `REBAR_BAR_DIAMETERS_IN` 7/9*, `_SINGLE_EXIT_MAX` 6/7*, `_REBAR_DB_IN` 6/9*, `REBAR_UNIT_WEIGHTS` 6/9*, `_V430_REBAR_UNIT_WT` 5/11*, `_V15C_LEDGER_SPANS` 5/7*, `LUMBER_SPECIES_GRADES` 5/10*, `ASSEMBLY_DEFAULTS` 5/12*, `ACI_C_C` 5/6*, `_R507_6_BACKSPANS` 4/8*, `WELD_DEPOSITION_RATE_LB_PER_MIN` 4/4*, `LUMBER_NOMINAL_TO_ACTUAL` 4/10*, `LUMBER_FC_PERP_PSI` 4/4*, `ACI_C_W` 4/4*, `_WCM_EXPOSURE_CAPS` 3/4*, `_V15C_CF_BENDING` 3/5*, `_R507_LEDGER_SPANS` 3/7*, `WELD_ETA_BY_PROCESS` 3/5*, `TOOL_DEFAULT_FLUTES` 3/3*, `SCREW_SHANK_DIA_IN` 3/4*, `REBAR_BEND_ALLOWANCE_DIAMETERS` 3/5*, `LUMBER_FC_PSI` 3/4*, `_V27_FEXX` 2/3*, `WELD_GAS_FLOW_CFH` 2/4*, `SHEET_AREAS_FT2` 2/3*, `LUMBER_EMIN_PSI` 2/4*, `_WZB_SSD` 1/24*, `_SECOND_STORY_SINGLE_EXIT_MAX` 1/2*, `WOOD_SPECIFIC_GRAVITY` 1/5*, `WIND_PRESSURE_CP` 1/3*, `WELD_DEPOSITION_EFFICIENCY` 1/4*, `PAINT_COVERAGE_FT2_PER_GAL` 1/3*, `NAIL_SHANK_DIA_IN` 1/4*, `BOLT_PROOF_LOADS_PSI` 1/6*
- **calc-electrical.js** (291): `_AMBIENT_FACTORS` 61/78, `_STD_OCPD_240_6` 31/37, `_STD_SIZE_CMILS` 25/28, `MOTOR_FLA_TABLE` 20/27, `GENERATOR_KW_STEPS` 18/19, `CONDUIT_AREAS_IN2` 16/18, `_GEC_250_66` 12/12, `NEC_314_16A_BOX_IN3` 12/14, `CABLE_BEND_RADIUS_TABLE` 12/16, `_PPE_BANDS` 11/11, `TRANSFORMER_KVA_STEPS_1PH` 9/11, `EGC_TABLE_AWG` 8/11, `_WORKING_SPACE_DEPTH` 7/9, `_THHN_AREAS_IN2` 7/12, `STD_SERVICE_AMPACITIES` 6/8, `POE_CLASSES` 6/8, `NEMA_HP_DERATE_TABLE` 6/10, `TRANSFORMER_KVA_STEPS` 5/11, `LV_DC_TOLERANCE_TABLE` 5/5, `CONDUCTOR_AREAS_IN2` 5/5, `STANDARD_SERVICE_AMPACITIES` 3/10, `_MOTOR_OCPD_MULT` 2/4, `POE_CABLE_OHMS_PER_100M` 2/3, `BOX_FILL_PER_CONDUCTOR_IN3` 2/7
- **calc-cross.js** (224): `NIOSH_FM_TABLE` 107/119*, `UNITS` 64/79*, `STATE_TAX_RATES` 40/51*, `_VBELT_HP_PER_BELT` 7/7*, `_J429_GRADES` 4/9*, `PULLEY_RIGS` 1/14*, `GSA_STANDARD_LODGING` 1/3*
- **calc-edu.js** (213): `PERIODIC_EXT` 200/204, `GPA_LETTER_POINTS` 8/13, `Z_CRITICAL` 2/5, `SBG_LETTER_BANDS` 2/5, `BELLCURVE_BANDS` 1/5
- **calc-usar.js** (205): `_APPC` 188/196, `_APPC_WIDTHS_FT` 5/5, `_PICKET_LB` 4/12, `_FLOOR_PSF` 4/4, `_CRIB_RATIO` 2/4, `_SPECIES_FACTOR` 1/3, `_CRIB_PRACTICAL_FT` 1/2
- **calc-agriculture.js** (162): `SCRIBNER_DECIMAL_C` 135/150*, `SCRIBNER_TABLE_16FT` 6/25*, `ROOT_GROWTH_AFFECTED_PCC` 6/7*, `THI_THRESHOLDS` 4/20*, `FL_OZ_PER` 3/4*, `TEST_WEIGHT_LB_PER_BU` 2/3*, `SCRIBNER_DECIMAL_C_LENGTHS_FT` 2/6*, `IRRIGATION_EFFICIENCY_PCT` 2/3*, `STD_MOISTURE_PCT` 1/3*, `DRY_OZ_PER` 1/2*
- **calc-hvac.js** (153): `FITTING_EQUIVALENT_LENGTH_FT` 46/48, `NEMA_HP_SIZES` 24/25, `VAPOR_PRESSURE_F_PSI` 23/32, `_HILPERT` 14/14, `HOOD_DUTY_MULTIPLIERS_CFM_PER_FT` 14/23, `DUCT_FITTINGS_C_O` 10/11, `U_FACTORS` 8/12, `OA_OCCUPANCY_PRESETS` 7/8, `GEO_LOOP_BTU_PER_FT` 4/6, `BASEBOARD_OUTPUT` 3/62
- **calc-fab.js** (100): `_V26_CROSS_SEQ` 32/40, `_MSG_STEEL_IN` 27/28, `_GSG_GALV_IN` 23/23, `_V26_UNC_TENSILE_AREA` 11/14, `_V26_8UN_TENSILE_AREA` 7/9
- **calc-service.js** (100): `SUPPORT_SPACING_TABLE` 29/30, `_COL_A_PCT` 23/25, `_COL_B_PCT` 20/25, `_SC_AL_75` 10/10, `_SC_CU_75` 9/12, `_DRYER_DEMAND_FACTOR` 8/11, `GAS_HEATING_VALUE` 1/2
- **calc-kitchen.js** (94): `SOUS_VIDE_HOLD_TABLE_F` 25/40, `PAN_CAPACITIES_QT` 20/21, `COOLING_BASE_MIN` 11/12, `INGREDIENT_DENSITIES_G_PER_CUP` 10/11, `SANITIZER_BANDS` 6/6, `BEER_LINE_RESISTANCE` 5/7, `SOUS_VIDE_DIFFUSIVITY` 4/5, `PLANK_SHAPE_CONSTANTS` 4/12, `KEG_SIZES_GAL` 4/5, `DRINK_METHOD_DILUTION` 3/4, `TPHC_WINDOWS` 2/3
- **calc-hvacairside.js** (92): `_ADPI_TABLE` 85/91, `_ADPI_PERFORATED` 5/5, `_ADPI_LOADS` 2/4
- **calc-machining.js** (90): `_B17_1_KEY_BANDS` 33/42, `BEARING_XY_TABLE` 25/36, `_STD_PD` 18/18, `MARIN_SURFACE` 6/8, `MARIN_RELIABILITY` 3/5, `SCREW_THREAD_HALF_ANGLE` 2/3, `COLUMN_END_K` 2/4, `MARIN_KC` 1/3
- **calc-feeder.js** (65): `_V26_STD_OCPD` 35/37, `_CLO_STD_240_6` 30/37
- **calc-reliefwater.js** (64): `_RTCR_TABLE` 57/65, `_J1` 4/12, `_BAFFLING` 3/5
- **calc-electricalfield.js** (63): `_STD_OCPD_240_6` 37/37, `_V941_STD_OCPD` 26/37
- **calc-refrigerant.js** (63): `REFRIGERANTS` 35/90, `CHARGE_OZ_PER_FT` 28/30
- **calc-hvacsystems.js** (60): `_PG_VISCOSITY_CP` 12/12, `FILTER_DP_TABLE` 8/10, `BOILER_PIPE_TABLE` 8/25, `ACH_TARGET_BANDS` 8/10, `_PG_SPECIFIC_HEAT` 7/12, `_PG_DENSITY_LB_FT3` 7/12, `COMPRESSOR_CYCLE_LIMITS` 6/8, `_PG_FREEZE_F` 4/4
- **calc-pipefit.js** (54): `_B16_5_GROUP_1_1` 38/42, `_MSS_SP58_ROD_LB` 7/10, `_PIPE_ALPHA` 6/7, `_B16_5_TEMPS_F` 3/7
- **calc-trucking.js** (52): `NMFC_DENSITY_BRACKETS` 23/36, `TRAILER_DIMENSIONS_IN` 18/24, `DIM_DIVISORS` 5/8, `REEFER_BURN_GPH` 3/4, `HOS_PROFILES` 3/20
- **calc-mechanic.js** (51): `_AWG_CIRCULAR_MILS` 14/14, `SPRING_MATERIALS` 10/15, `FUEL_PROPERTIES` 9/12, `HYD_LINE_BANDS` 4/6, `GEAR_TOOTH_SYSTEMS` 4/6, `FASTENER_MODULUS_PSI` 4/5, `SHAFT_MATERIALS` 2/6, `PAD_WEAR_RATE` 2/3, `_BMEP_FACTOR` 1/2, `_ANODE_CAPACITY_AH_PER_LB` 1/3
- **calc-riggingfield.js** (50): `WIRE_ROPE_CLIP_ROWS` 50/58
- **calc-motor.js** (49): `_OCPD_STANDARD_SIZES` 32/37, `_NEC_430_7B_KVA_PER_HP` 17/19
- **calc-solar.js** (48): `_PV_STD_OCPD_A` 19/22, `_EV_BREAKER_SIZES` 16/18, `_NEC_310_16_CU_75C` 13/13
- **calc-floodfight.js** (47): `_MH_TABLE` 47/50
- **calc-rigging.js** (45): `DD_CURVE` 19/22, `_WIRE_ROPE_STD_DIA` 12/14, `EYEBOLT_DERATE` 8/10, `SHACKLE_DERATE` 6/6
- **calc-lowvoltage.js** (43): `_TIA_G2_SCREENED` 9/9, `_BATTERY_STANDARD_AH` 9/11, `_TIA_G2_TEMPS` 8/9, `_FIBER_DEFAULT_ATT` 8/8, `_TIA_G2_UTP` 6/9, `_COAX_DEFAULT_LOSS` 3/3
- **calc-airquality.js** (37): `_PG_SIGMA` 37/48*
- **calc-hvacservice.js** (36): `_STD_OCPD_A` 23/30, `_V594_FUELS` 4/12, `_BEF_MIN` 3/4, `DUCT_LEAKAGE_LIMITS_2024` 3/12, `DUCT_LEAKAGE_LIMITS_2021` 2/4, `_V609_AFR` 1/3
- **calc-electricalreferences.js** (33): `_BURIAL_COVER` 33/35
- **calc-stage.js** (33): `TRUSS_CAPACITY_CURVES` 25/36, `SPL_OCTAVE_BANDS_HZ` 5/7, `RIGGING_HARDWARE` 3/5
- **calc-rescue.js** (23): `_V27_DD_EFFICIENCY` 17/20, `ROPE_RIGS` 6/14
- **calc-process.js** (20): `_RFD_ALLOY` 13/15, `_RFD_SAND` 3/4, `_RFD_SUPERHEAT_C` 2/12, `_RFD_COOLING` 2/3
- **calc-lab.js** (15): `_VDW_CONSTANTS` 15/18
- **calc-fire.js** (14): `SPRINKLER_HAZARD_MIN_DENSITY` 4/5, `SPRINKLER_HAZARD_MIN_AREA_FT2` 4/5, `HOSE_FRICTION_COEFFICIENTS` 3/6, `MASTER_STREAM_TYPES` 2/6, `NFPA1142_TANKER_SIZES_GAL` 1/4
- **calc-relief.js** (12): `_SAFE_ROOM` 7/10, `_POD_TYPES` 3/15, `_USABLE_REDUCTION` 2/3
- **calc-concrete.js** (11): `_DEFL_COEFF` 7/17*, `_RC_HMIN_DENOMS` 4/8*
- **calc-treatment.js** (11): `_WATER_VISCOSITY_PAS` 9/18, `_POOL_CL_PRODUCTS` 2/4
- **calc-field.js** (10): `TERRAIN_FACTORS` 4/5, `WATER_LITERS_BASELINE` 3/4, `EXERTION_KCAL_FACTOR` 3/4
- **calc-solarfield.js** (10): `_PV_EGC_TABLE_CU` 10/11
- **calc-gas.js** (9): `_FUEL_DEFAULTS` 6/6, `_IFGC_CR` 2/2, `GAS_PROPERTIES` 1/4
- **calc-arborist.js** (8): `GREEN_DENSITY` 6/12*, `_V608_TOLERANCE` 2/3*
- **calc-masonry.js** (8): `_PRISM_FM_TABLE` 8/18
- **calc-powerquality.js** (8): `_MG1_DERATE` 4/12, `_K_RATINGS` 4/7
- **calc-restoration.js** (8): `WATER_CLASS_LOAD_GAL_FT2` 3/4, `IICRC_LGR_FT3_PER_PINT_BY_CLASS` 3/4, `HEPA_LOADING` 2/4
- **calc-stageproduction.js** (8): `MIRED_CORRECTIONS` 8/9
- **calc-debris.js** (7): `_VCM` 2/4*, `_V_MULT` 1/3*, `_FIXED_RANGE_CY` 1/8*, `_CY_PER_TON` 1/3*, `_CATEGORY_CY` 1/5*, `_B_MULT` 1/3*
- **calc-references.js** (7): `SALES_TAX_NEXUS` 7/64
- **calc-shop.js** (7): `DUST_DUCT_SIZES_IN` 7/10
- **calc-water.js** (7): `COAGULANT_PRODUCTS` 5/8, `POOL_CHLORINE_TYPES` 2/3
- **calc-elecdesign.js** (6): `IEEE80_KF` 6/7
- **calc-finish.js** (6): `_GUTTER_PITCH` 4/5, `_THINSET_COVERAGE` 1/3, `_FLOORING_WASTE` 1/3
- **calc-oilgas.js** (6): `_DAK` 5/12, `_OG_CLASS_DESIGN_FACTOR` 1/4
- **calc-metalair.js** (5): `_FEXX` 5/6
- **calc-wind.js** (5): `_LANCZOS` 5/9
- **calc-lineworker.js** (4): `_NESC_DISTRICTS` 4/12
- **calc-winterops.js** (4): `_NACL_FREEZE_F` 4/14
- **calc-labmolecular.js** (2): `NUCLEIC_ACID_FACTORS` 2/4
- **calc-specialtytrades.js** (2): `GLASS_TYPE_FACTOR` 2/3
- **calc-realestate.js** (1): `SECTION_121_CAP` 1/4
