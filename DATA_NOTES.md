# Data notes

Notes on what the published data contains, how older NCES Common Core of Data (CCD) files map onto
our schema, and known gaps. See [elt/README.md](elt/README.md) for sources, download links and file
formats.

## Coverage

| Dataset | Years | Notes |
| --- | --- | --- |
| Directory | 1986-87 to 2024-25 | School level from 2000-01; charter status from 1998-99 |
| Membership | 1986-87 to 2024-25 | Race x grade x sex from 1998-99; separate grade and race totals before that |
| FRL | 1987-88 to 2024-25 | Free lunch only before 1998-99; reduced-price and total from 1998-99; direct certification from 2016-17 |

## Membership

Every year uses the same schema: `school_year`, `ncessch`, `leaid`, `state_leaid`, `state_code`,
`grade`, `race_ethnicity`, `sex`, `student_count`. Rows hold the finest breakdown NCES published
for that year.

### 1986-87 to 1997-98: totals only

These years report enrollment by grade and enrollment by race, but never crossed, and never by sex.
They are stored as two sets of rows per school, using "all" categories for the missing dimensions:

| Rows | `grade` | `race_ethnicity` | `sex` |
| --- | --- | --- | --- |
| Grade totals | `Pre-Kindergarten` ... `Grade 12`, `Ungraded` | `All races/ethnicities` | `All sexes` |
| Race totals (from 1987-88) | `All grades` | one of 5 races | `All sexes` |

Grouping by any one dimension still works. To get a total, sum only one set of rows:

```sql
-- total enrollment, any year
SELECT school_year, sum(student_count) FROM membership WHERE grade <> 'All grades' GROUP BY 1;

-- by race, any year
SELECT school_year, race_ethnicity, sum(student_count)
FROM membership WHERE race_ethnicity <> 'All races/ethnicities' GROUP BY ALL;

-- by grade, any year
SELECT school_year, grade, sum(student_count) FROM membership WHERE grade <> 'All grades' GROUP BY ALL;
```

From 1998-99 on there are no "all" rows, so these filters change nothing.

Grade totals match each school's reported total (`MEMBER`). Race totals are lower because some
schools didn't report race: about 74% of enrollment in 1987-88, rising to over 99% by 1993-94.

### Race/ethnicity categories over time

| Years | Categories |
| --- | --- |
| 1986-87 to 2007-08 | 5: American Indian or Alaska Native, `Asian or Pacific Islander`, Hispanic/Latino, Black or African American, White |
| 2008-09 to 2009-10 | 7 categories allowed but optional: 7 of 58 states used them in 2008-09 and 14 in 2009-10. Asian is stored as `Asian`, but states still reporting 5 races include Pacific Islander in it. |
| 2010-11 onward | 7: adds Native Hawaiian or Other Pacific Islander and Two or more races |

The app's race charts plot the 7 current categories, so `Asian or Pacific Islander` (before 2008-09)
counts toward totals but isn't charted.

### Sex

- 1986-87 to 1997-98: not reported; stored as `All sexes`.
- 1998-99 to 2006-07: NCES has a "gender unknown" column, stored as `Not reported`. It's large in
  some years (about 2.4M to 4.5M students a year from 1998-99 to 2003-04) and small after that.

### Completeness

- From 1998-99, detail cells don't always add up to the school's total enrollment. The detail
  matches NCES's own race totals; the gap is students not reported by race.
- 1998-99 detail is sparse: many states reported only totals, so it sums to about 34M of the ~46M
  students enrolled.
- Wide-format years (1986-87 to 2015-16) mark missing (-1), not applicable (-2) and suppressed counts
  with negative codes. Those cells are dropped, the same way later years drop rows that aren't
  flagged `Reported`. Because of this, the 2014-15 and 2015-16 grade charts now show only grades with
  counts rather than zero bars for every grade.

## FRL

`frl.parquet` has one row per school per year: `free_lunch`, `reduced_price_lunch`,
`free_and_reduced_lunch`, `direct_certification`. Missing, not applicable and suppressed values are
`NULL`.

- 1987-88 to 1997-98 only report free-lunch eligibility.
- `free_and_reduced_lunch` is NCES's reported total. Some schools report only the total, so it can be
  larger than `free_lunch + reduced_price_lunch`; in 1998-99 the reported total is often missing.
- Coverage varies by state and year:
  - 1987-88 to 1990-91 cover only a third to half of schools; 1991-92 about two-thirds.
  - 2011-12 is missing for about 80% of California schools.
- NCES's 2014-15 file has 30 rows with no school year and no counts; they are dropped.

## Directory

- Older files lack fields added later: school level starts in 2000-01, charter status in 1998-99,
  and grades offered aren't loaded before 2014-15.
- Status and type are NCES numeric codes in every year. Charter is normalized to `Yes`/`No`/`Not reported`.
- Schools are geocoded with the nearest available EDGE year (2015-16 onward), so schools that closed
  before 2015-16 have no coordinates.
- Search lists each school's latest year, so it now includes schools that closed as far back as 1986-87.

## Identifiers

`leaid` is the 7-digit NCES district ID, the first 7 characters of `ncessch`. Before this change,
the directory and membership files used the first 8 characters.

## Release timing

NCES publishes a year's membership (052) and FRL (033) files together with the directory (029),
about 14 to 16 months after the October 1 count date. In recent years that has meant December or
January of the following school year.

The date in a CCD file name is the "as of" date (the states' submission deadline), not the release
date. Public release usually follows 4 to 5 months later.

| School year | As-of date in file name | Membership released |
| --- | --- | --- |
| 2018-19 | 2019-09-10 | April 2020 |
| 2019-20 | 2020-08-21 | March 2021 |
| 2020-21 | 2021-08-06 | January 2022 |
| 2022-23 | 2023-08-30 | January 2024 |
| 2023-24 | 2024-07-31 | December 2024 |
| 2024-25 | 2025-07-30 | December 30, 2025 |
| 2025-26 | — | Scheduled for Q4 2026 |

- **Preliminary directory files** (version `0a`/`0b`) come out each summer, with an as-of date in May
  and release in July or August. The 2025-26 preliminary directory has a May 6, 2026 as-of date and
  was released July 14, 2026. It has no membership or FRL, so it isn't ingested.
- **Versions:** `1a` is the final release. `2a` is a correction release; for 2024-25 it re-issued only
  the lunch file, with Pennsylvania suppressed.
- **2025-26 membership:** the NCES release calendar (updated October 28, 2026) lists 2025-26
  directory, membership and lunch eligibility files for Q4 2026. Expect them in late December 2026
  to February 2027. NCES's 2025 staffing cuts didn't delay the 2024-25 release.
- **When it lands:** add `sy2526` entries with the new `url` to `membership`, `directory` and `frl`
  in `elt/schemas/config.yml`, run `extract`, then rebuild.

Sources:

- [NCES release calendar](https://ies.ed.gov/nces-statistical-products-release-calendar)
- [NCES blog on CCD release timing](https://nces.ed.gov/learn/blog/common-core-data-ccd-nonfiscal-data-releases-how-national-center-education-statistics-improved)
- [2024-25 release announcement](https://ies.ed.gov/learn/news/2024-25-common-core-data-ccd-universe-data-files-now-available-0)
- [CCD revision history](https://nces.ed.gov/ccd/psu_rev.asp)
