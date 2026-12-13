# roughlogic.com Specification v2060 -- Drainage Slope: The IPC Minimum for a Pipe Size (`calc-plumbing.js`, enhancement)

> **Status: LANDED 2026-12-12. Enhancement spec.** Adds one optional input and three outputs to `slope`.
> No new tile; a slope entered without a pipe size answers exactly as before.

## 1. The gap

"What slope for a 4 inch sewer pipe" is the first question a plumber asks of a drain, and nothing answered
it. `slope` only converted a slope between inches per foot, percent and degrees; the IPC Table 704.1
minimum lived inside `sanitary-dfu` as a warning that needs a fixture count first.

## 2. The change

An optional **Drain pipe size** (nominal: 1-1/4, 1-1/2, 2, 2-1/2, 3, 4, 5, 6, 8, 10, 12 in) adds:

```
min_in_per_ft = 1/4    for 2-1/2 in and smaller       (IPC 2027 Table 704.1, identical in 2021)
              = 1/8    for 3 to 6 in
              = 1/16   for 8 in and larger
min_percent   = min_in_per_ft / 12 x 100
meets_minimum     = in_per_ft >= min_in_per_ft          (only when a slope is entered)
```

A size alone answers the minimum. A size between the table's rows (3.5 in) is refused, not rounded.

An optional **Pipe run (ft)** turns a slope into the fall a plumber sets the ends by:

```
fall_in     = in_per_ft x length_ft       (when a slope is entered)
min_fall_in = min_in_per_ft x length_ft   (when a pipe size is entered)
```

A run of 0 or less is refused.

## 3. Verification

| Input | Result |
| --- | --- |
| 4 in pipe | 1/8 in/ft, 1.04 % |
| 2 in pipe | 1/4 in/ft, 2.08 % |
| 8 in pipe | 1/16 in/ft, 0.52 % |
| 1/8 in/ft on 2 in pipe | below the minimum |
| 1/8 in/ft on 3 in pipe | meets it (exactly at the limit) |
| rise 1, run 4, no size | 3 in/ft (unchanged) |
| 3 in pipe, 40 ft run | minimum fall 1/8 x 40 = 5 in |
| 1/4 in/ft, 40 ft run | fall 10 in |
| 1/4 in/ft, 4 in pipe, 60 ft | fall 15 in, minimum 7.5 in, meets it |

Pinned in `test/unit/calc-plumbing-slope-min.test.js` and `door-everyday-batch-90`.
