# roughlogic.com Specification v2066 -- Conduit Fill Finds the Smallest Trade Size (`calc-electrical.js`, enhancement)

> **Status: LANDED 2026-12-12. Enhancement spec.** Optional inputs on `conduit-fill`. A trade size and
> a conductor list entered answer exactly as before.

## 1. The gap

"What size conduit for 3 #6 THHN" read nothing. The tile only checked a trade size the reader already
picked, and its conductors arrived as a list the agent door cannot fill from a sentence.

## 2. The change

| Input | Rule |
| --- | --- |
| `insulation`, `awg`, `count` | one wire size given flat is the conductor list of one (`[{ insulation, awg, count }]`); a list passed in still wins |
| `trade_size` blank | each bundled size is tried smallest first, by area, and the first that passes is returned as `smallest_trade_size` with its full check |

The pass test is unchanged: 53% for one conductor, 31% for two, 40% for three or more, with NEC
Chapter 9 Note 7's round-up for same-size conductors. Past 2 in it refuses and points to a larger
raceway or a split run. The page's trade-size list gains "Smallest that passes".

The door reads "3 #6 THHN", "4 number 10 wires", "4 4/0 THHN" as the count and the size, and
"PVC" or "rigid" as that raceway. Schedule 80 is not bundled, so it is asked, not assumed.

## 3. Verification (THHN; NEC Annex C Table C.1 where it lists the count)

| Conductors | Raceway | Smallest | Fill |
| --- | --- | --- | --- |
| 3 #6 | EMT | 3/4 in | 28.5% (C.1: 4 fit) |
| 6 #8 | EMT | 3/4 in | 41.2%, passes by Note 7 (C.1: 6 fit) |
| 9 #12 | EMT | 1/2 in | 39.4% (C.1: 9 fit) |
| 3 #2 | RMC | 1 in | 39.2% |
| 4 4/0 | PVC 40 | 2 in | 39.3% |
| 8 4/0 | EMT | none up to 2 in (77.2%) | refused |

Pinned in `test/unit/calc-electrical-conduit-fill-smallest.test.js` and `door-everyday-batch-90`.
