# roughlogic.com Specification v2054 -- Round Duct Airflow and Velocity (calc-velocity.js, Group C, HVAC, 1 New Tile)

> **Status: LANDED 2026-12-08 (proposed 2026-12-08). Single-tile spec.**

> **The gap.** "What CFM does a 6 inch duct carry at 900 fpm?" and its inverse, "how fast is 100 CFM moving in a 6 inch duct?", are the two most common duct checks on a service call, and the catalog answers neither. `duct-sizing` sizes a duct from CFM and a friction rate, not from a velocity. `coil-face-area` divides CFM by a face velocity, but for a coil, and it returns an area rather than a round duct's diameter. `duct-velocity-pressure` converts a velocity to a velocity pressure and never touches an area. `pitot-traverse-cfm` does multiply an area by a velocity, but it wants a velocity pressure in inches of water and is rectangular only. `dust-collection-duct` is sized backward for conveying velocity and takes no diameter at all. The relation itself, Q = A x V, is the first thing a balancer writes down.

## 1. Inheritance and conventions

Group C (HVAC), `calc-velocity.js`, beside `duct-velocity-pressure` and `refrigerant-velocity`, whose exported-renderer pattern and local `_v23h*` helpers this tile follows verbatim. Contract: a non-positive diameter, airflow, or velocity returns `{ error }`; no numeric output is ever `Infinity`. Citation discipline (v19/v22): the continuity relation Q = A x V and the ACCA Manual D / ASHRAE Fundamentals velocity ranges, by name, `GOVERNANCE.general`.

## 2. The tile

### 2.1 `round-duct-airflow` -- Round Duct Airflow and Velocity

```
area_ft2     = (pi / 4) x (diameter_in / 12)^2
cfm          = area_ft2 x velocity_fpm          (solve_for "cfm")
velocity_fpm = cfm / area_ft2                   (solve_for "velocity")
```

A 6 in round duct has 0.196 ft^2 of free area, so at 900 fpm it carries 177 CFM; the same duct carrying 100 CFM is moving 509 fpm. Both directions come from one relation, which is why they are one tile.

**Inputs:** which way to solve (CFM from a velocity, or velocity from a CFM), duct inside diameter (in), airflow (CFM), air velocity (fpm). The select opens on "CFM from velocity" and the compute's own default matches it, so a reader who names only the two figures gets an answer rather than a mode error.

**Outputs:** the figure solved for, the free area, and a note placing the velocity against the ranges Manual D uses -- roughly 600 to 900 fpm in a residential branch, 700 to 1,200 in a trunk, with noise the practical limit above about 900 fpm in a branch run.

**Not in scope.** Solving for the diameter. `duct-sizing` already sizes a duct from CFM and a friction rate, which is how a duct is actually picked; a velocity-only diameter invites sizing a system with no pressure budget at all. The tile reports the velocity and leaves the size to the sizing tile.

**Why a diameter and not two sides.** Round only, deliberately. A rectangular duct is given as two numbers and `pitot-traverse-cfm` already takes a width and a height; a single size means a round duct, which is the reading query-fill was taught on 2026-12-08.

## 3. Verification

Worked example: 6 in at 900 fpm = 176.7 CFM. Independent check -- 0.19635 ft^2 x 900 = 176.7, and the inverse at 100 CFM returns 509.3 fpm, whose product back through the area returns 100. A reference block in `test/unit/calc-velocity.test.js` cross-checks the area against the circle area computed from the radius in feet rather than from the formula as written, and pins the round trip.
