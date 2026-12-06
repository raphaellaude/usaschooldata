# ELT

## Pipeline

```
uv run python main.py extract     # download raw sources into $DIRECTORY/raw (skips files already present)
uv run python main.py geocode
uv run python main.py directory
uv run python main.py membership
uv run python main.py frl
uv run python main.py districts
uv run python main.py tiles
uv run python main.py catalog
```

Every step takes `-y/--school-year` (e.g. `-y sy9899 -y sy1314`) and defaults to every year in
`schemas/config.yml`. `extract` also takes `-d/--dataset` (`membership`, `directory`, `geocode`, `frl`,
`universe`, `tiger`).

`schemas/config.yml` is the source of truth for what is downloaded and how each year's columns map
to our schema: every download link lives there as `url`, `urls` or `layout_url`.

## Sources

All school data comes from the [NCES Common Core of Data (CCD)](https://nces.ed.gov/ccd/files.asp)
nonfiscal school files. The listing on that page is backed by a JSON API that is handy for finding
new files: `https://nces.ed.gov/ccd/datatables/api/File/2/7/{year_id}/0/0/0` (nonfiscal, school level),
where `year_id` comes from `https://nces.ed.gov/ccd/datatables/api/Lookup/` (1 = 1986-87 ... 40 = 2025-26).

### 2014-15 onward: one file per component

`https://nces.ed.gov/ccd/data/zip/ccd_sch_{component}_{yy}{yy}_{version}.zip`

| Component | Raw dir | Format |
| --- | --- | --- |
| `029` Directory | `raw/directory` | Wide, one row per school |
| `052` Membership | `raw/membership` | Long (`GRADE`, `RACE_ETHNICITY`, `SEX`, `STUDENT_COUNT`, `DMS_FLAG`) from 2016-17; wide before that |
| `033` Lunch program eligibility (FRL) | `raw/frl` | Long (`DATA_GROUP`, `LUNCH_PROGRAM`, `STUDENT_COUNT`) from 2016-17; wide (`FRELCH`, `REDLCH`, `TOTFRL`) before that |
| `059` Staff, `129` School characteristics | not used | |

2014-15 files are tab-delimited `.txt`; later years are CSV (2015-16 and 2016-17 ship CSV and SAS
as separate zips, later years bundle both). Some zips require 7z and some CSVs contain invalid
UTF-8, which we strip.

A preliminary 2025-26 directory file exists but isn't configured; see
[DATA_NOTES.md](../DATA_NOTES.md#release-timing).

### 1986-87 to 2013-14: school universe files

Before 2014-15, NCES published one "Public Elementary/Secondary School Universe Survey" file per year
that covers directory, membership and FRL. These are configured under `universe` and normalized to
`/tmp/universe/{year}.parquet` (all VARCHAR, two-digit year suffixes stripped from column names, e.g.
`AMPKM98` -> `AMPKM`, plus a `SCHOOL_YEAR` column), which the directory, membership and FRL steps
then read.

| Years | Files | Format |
| --- | --- | --- |
| 2007-08 to 2013-14 | `sc071b_txt.zip` ... `sc132a_txt.zip` | Tab-delimited with a header. Column names carry a year suffix through 2009-10 (`SCHNAM07`). |
| 1998-99 to 2006-07 | `sc981c{ai,kn,ow}_dat.zip` ... `sc061c{ai,kn,ow}_dat.zip` | Fixed-width, split into three state groups (AI, KN, OW). Positions come from the record layout (`psu98lay.txt` ... `psu061clay.txt`). |
| 1986-87 to 1997-98 | `psu86{ai,kn,ow}_dat.zip` ... `psu97{ai,kn,ow}_dat.zip` | Fixed-width, three state groups, layouts `psu86lay.txt` ... `psu97lay.txt`. |

Data files are at `https://nces.ed.gov/ccd/data/zip/` and layouts at `https://nces.ed.gov/ccd/data/txt/`.
They are Windows-1252 encoded.

What each era contains:

| Years | Directory | Membership | FRL |
| --- | --- | --- | --- |
| 2010-11 to 2013-14 | name, status, type, level, charter | race x grade x sex, 7 races | free, reduced, total |
| 2008-09 to 2009-10 | same | race x grade x sex, 7 races optional (7 of 58 states in 2008-09, 14 in 2009-10) | same |
| 1998-99 to 2007-08 | same (no level before 2000-01) | race x grade x sex, 5 races (Asian includes Pacific Islander); 1998-99 to 2006-07 also have sex "unknown" | same |
| 1986-87 to 1997-98 | name, status, type | grade totals and race totals only, never crossed | free lunch only (from 1987-88) |

See [DATA_NOTES.md](../DATA_NOTES.md) for how each era maps onto our schema and known gaps in the data.

### Geocodes

NCES EDGE public school geocodes, `https://nces.ed.gov/programs/edge/data/EDGE_GEOCODE_PUBLICSCH_{yy}{yy}.zip`
(2015-16 onward), downloaded to `raw/edge`. Directory years without a geocode file use the nearest year.

### School district boundaries

Census TIGER/Line 2025 unified, elementary and secondary school districts, one zip per state:
`https://www2.census.gov/geo/tiger/TIGER2025/{UNSD,ELSD,SCSD}/tl_2025_{fips}_{unsd,elsd,scsd}.zip`,
downloaded to `raw/tiger`. `extract` reads the file list from each directory index.

## Outputs

- `directory.parquet`: one row per school per year, 1986-87 onward
- `membership/school_year=*/state_leaid=*/*.parquet`: race x grade x sex counts from 1998-99; grade
  and race totals for 1986-87 to 1997-98
- `frl.parquet`: one row per school per year with `free_lunch`, `reduced_price_lunch`,
  `free_and_reduced_lunch` and `direct_certification` (2016-17 onward), 1987-88 onward
- `geocode/*.parquet`, `districts.parquet`, `tiles/*.pmtiles`
- `catalog.duckdb`: views over the published files

### Dev set up

Set the following env vars

```
DIRECTORY=../data # or path to your data mount
```
