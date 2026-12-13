# roughlogic.com Specification v2062 -- Lumber Spans: The Smallest Size for a Span (`calc-construction.js`, enhancement)

> **Status: LANDED 2026-12-12. Enhancement spec.** Adds one optional input and two outputs to
> `lumber-spans`. With it blank, the tile answers exactly as before.

## 1. The gap

The tile answers "how far will a 2x10 span" -- but the question a framer asks is the other way round:
"what size joist for a 14 ft span". It read nothing, because the tile had no box for a span.

## 2. The change

An optional **Required span (ft)** tries each nominal size in order (2x4, 2x6, 2x8, 2x10, 2x12) with the
same species, load, spacing and deflection limit, and returns the first whose allowable span reaches it:

```
smallest_size = first size with allowable_span_ft >= required_span_ft
```

The result is that size's full check (span, bending, deflection, governing case) plus `required_span_ft`
and `smallest_size`. The nominal size chosen is ignored while a required span is entered. When no size
reaches it, the tile says so and points to a closer spacing, a beam or engineered lumber.

## 3. Verification (DF-L No. 2, 50 psf total, 40 psf live, 16 in o.c., L/360)

| Required span | Allowable spans by size | Smallest |
| --- | --- | --- |
| 10 ft | 2x6 9.74, 2x8 12.78 | 2x8 |
| 14 ft | 2x8 12.78, 2x10 15.61 | 2x10 |
| 17 ft | 2x10 15.61, 2x12 18.10 | 2x12 |
| 22 ft | 2x12 18.10 | none (refused with the alternatives) |

Each cell is the tile's own per-size answer, so the search adds no new mechanics. Pinned in
`test/unit/calc-construction-lumber-span-required.test.js` and `door-everyday-batch-90`.
