# roughlogic.com Specification v2068 -- Room Supply Airflow (CFM) from the Room Load (`calc-hvacairside.js`, new tile)

> **Status: LANDED 2026-12-13.** One new tile, `room-supply-cfm` (Group C, hvac).

## 1. The gap

"How many cfm does a room need" matched nothing, and "room cfm 6000 btu 20 degree delta t" reached
`hydronic-gpm-deltat`, a WATER flow rate. The catalog has the sensible-heat equation inside four tiles
(duct heat gain, infiltration load, coil SHR, chilled-water ton-hours), none solved for a room's air.

## 2. The tile

```
CFM = room sensible load (Btu/hr) / (1.08 x dT)     1.08 = 0.075 lb/ft3 x 0.24 Btu/lb-F x 60 min/hr
```

| Input | Default | Bounds |
| --- | --- | --- |
| Room sensible load (Btu/hr) | none: asked for | > 0, <= 1,000,000 |
| Supply-to-room temperature difference (F) | 20 (55 F supply, 75 F room) | 5 to 80 |

The load is the room's SENSIBLE share from a Manual J room-by-room calculation: latent load is removed at
the coil. No per-square-foot rule of thumb: the room's load decides. ASHRAE Fundamentals (air-side
equations) and ACCA Manual D; sea-level standard air (the note names the altitude correction).

## 3. Verification

| Load | dT | CFM |
| --- | --- | --- |
| 6,000 | 20 | 277.8 |
| 12,000 | 20 | 555.6 |
| 6,000 | 50 | 111.1 |

`test/unit/calc-hvacairside-room-supply-cfm.test.js` derives 1.08 from density x specific heat and round-trips
the airflow through `infiltration-load`'s own Qs = 1.08 CFM dT; worked example, bounds pin and door test.
