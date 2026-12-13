# roughlogic.com Specification v2071 -- Concrete Volume Takes a Count (`calc-construction.js`, enhancement)

> **Status: LANDED 2026-12-13. Enhancement spec.** `concrete` gains `count`.

## 1. The gap

"How much concrete for 10 sonotubes 12 inch 4 ft deep" answered OK for ONE tube (0.116 yd3): the tile
had no count, and the door read the 10 nowhere.

## 2. The change

`count` (blank is 1; a whole number 1 to 100,000) multiplies the volume of any shape: N piers, N
footings, N identical pours. Bags follow from the total. The page gains "How many (piers, footings or
pours; blank is one)". The door reads "10 sonotubes/piers/post holes/tubes/caissons" as the count.

## 3. Verification

Ten 12 in tubes 4 ft deep: 10 x pi x 0.5^2 x 4 = 31.42 ft3 = 1.164 yd3 (58 80-lb bags with 10% waste).
One tube is 0.116 yd3, as before; count 1 changes nothing (worked example unchanged).
`test/unit/calc-construction-concrete-count.test.js`; door test in batch-90.
