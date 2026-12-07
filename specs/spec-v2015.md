# roughlogic.com Specification v2015 -- Hourly to Salary (`calc-cross.js`, Group G, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** Group G, beside `overtime`; no new dependency.
>
> **The gap.** The website ranker answered "hourly to salary" with `equipment-hourly-rate`. `overtime` splits a week's hours into pay bands, but nothing converted a wage to a salary or back.

## 1. The tile: `hourly-to-salary`

| | |
|---|---|
| Inputs | `hourly_rate` (default 25), `hours_per_week` (40), `weeks_per_year` (paid weeks, 52), `annual_salary` (0 = convert from hourly) |
| Math | hours a year = hours per week x paid weeks; annual = hourly x that (or hourly = salary / that); monthly / 12, biweekly / 26, weekly = hourly x hours per week |
| Basis | 2,080 hours is the conventional full-time year; federal pay divides by 2,087 (5 U.S.C. 5504(b)), noted, not used |
| Guards | hours per week 0-168; paid weeks 0-52.18; salary >= 0; an hourly rate or a salary required |

## 2. Worked example

$25 x 40 x 52 = $52,000 a year, $4,333.33 a month, $2,000 biweekly. $60,000 a year = $28.85 an hour.

## 3. Tests

`test/unit/calc-cross-hourly-to-salary.test.js`; a bounds pin; a worked-example row; six search aliases.
