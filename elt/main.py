import logging
import os
import re
import shutil
import subprocess
from pathlib import Path
from urllib.request import Request, urlopen

import click
import duckdb
import yaml
from jinja2 import Environment, FileSystemLoader, StrictUndefined

from elt.constants import (
    DATA_URL,
    DIRECTORY,
    SCHEMAS_DIR,
    SQL_DIR,
)
from elt.utils import recursive_unzip, source_relation, url_filename

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@click.group()
def cli():
    pass


@cli.command(name="extract")
@click.option(
    "-d",
    "--dataset",
    type=click.Choice(
        ["membership", "directory", "geocode", "frl", "universe", "tiger"]
    ),
    multiple=True,
    required=False,
)
@click.option("-y", "--school-year", type=str, multiple=True, required=False)
def extract(dataset: list[str], school_year: list[str]):
    with open(str(SCHEMAS_DIR / "config.yml")) as f:
        config = yaml.safe_load(f.read())

    headers = {"User-Agent": "usaschooldata-elt"}
    failed = []
    for ds in dataset or config:
        if ds == "tiger":
            urls = []
            for index_url in config["tiger"]["index_urls"]:
                with urlopen(Request(index_url, headers=headers)) as response:
                    html = response.read().decode("utf-8", errors="ignore")
                names = sorted(set(re.findall(r'href="(tl_\w+\.zip)"', html)))
                urls += [index_url + name for name in names]
        else:
            urls = [
                url
                for yr, year_config in config[ds].items()
                if not school_year or yr in school_year
                for url in [
                    year_config.get("url"),
                    *year_config.get("urls", []),
                    year_config.get("layout_url"),
                ]
                if url
            ]

        dest_dir = Path(DIRECTORY) / "raw" / {"geocode": "edge"}.get(ds, ds)
        dest_dir.mkdir(parents=True, exist_ok=True)
        for url in urls:
            dest = dest_dir / url_filename(url)
            if dest.exists():
                continue
            logger.info(f"Downloading {url}")
            partial = dest.with_name(dest.name + ".part")
            try:
                with (
                    urlopen(Request(url, headers=headers)) as response,
                    open(partial, "wb") as f,
                ):
                    shutil.copyfileobj(response, f)
                partial.rename(dest)
            except OSError as e:
                logger.error(f"Failed to download {url}: {e}")
                partial.unlink(missing_ok=True)
                failed.append(url)

    if failed:
        raise click.ClickException(f"{len(failed)} downloads failed: {failed}")


@cli.command(name="directory")
@click.option(
    "-y",
    "--school-year",
    type=str,
    multiple=True,
    required=False,
)
def directory(school_year: list[str]):
    conn = duckdb.connect(":memory:")

    env = Environment(loader=FileSystemLoader(SQL_DIR), undefined=StrictUndefined)
    template = env.get_template("directory.sql")

    with open(str(SCHEMAS_DIR / "config.yml")) as f:
        config = yaml.safe_load(f.read())

    for yr in school_year or config["directory"]:
        logger.info(f"processing {yr}")
        year_config = config["directory"][yr]
        table_name = year_config["table_name"]

        assert DIRECTORY is not None and os.path.exists(DIRECTORY), (
            f"Directory {DIRECTORY} does not exist"
        )
        source = source_relation("directory", yr, config, ", sample_size=-1")

        data_prep_sql = template.render(source=source, mapping=year_config["mapping"])
        sql = f"CREATE OR REPLACE TABLE {table_name} AS\n{data_prep_sql}"
        conn.execute(sql)

        write_sql_template = f"""
        COPY (
            SELECT
                *,
                substr(ncessch, 1, 7) as leaid,
                substr(ncessch, 1, 2) as state_leaid,
            FROM {table_name}
            ORDER BY ncessch
        ) TO '{DIRECTORY}/directory/{table_name}.parquet' (
            FORMAT parquet,
            OVERWRITE_OR_IGNORE,
            COMPRESSION snappy
        );
        """
        conn.execute(write_sql_template)

    # Combine into one table
    combine_sql = f"""
    COPY (
        SELECT
            *,
            ROW_NUMBER() OVER (PARTITION BY ncessch ORDER BY school_year DESC) as school_year_no
        FROM (
            SELECT
                d.*,
                g.latitude,
                g.longitude,
                g.county_code,
                g.county_name,
                g.school_year AS geocode_school_year,
            FROM read_parquet('{DIRECTORY}/directory/*.parquet', union_by_name = true) d
            LEFT JOIN '{DIRECTORY}/geocode/*.parquet' g USING (ncessch)
            QUALIFY ROW_NUMBER() OVER (
                PARTITION BY d.ncessch, d.school_year
                ORDER BY abs(left(d.school_year, 4)::INT - left(g.school_year, 4)::INT), g.school_year DESC
            ) = 1
        )
        ORDER BY school_year_no = 1 DESC, school_year DESC, ncessch
    ) TO '{DIRECTORY}/directory.parquet'
    """
    conn.execute(combine_sql)


@cli.command(name="geocode")
@click.option(
    "-y",
    "--school-year",
    type=str,
    multiple=True,
    required=False,
)
def geocode(school_year: list[str]):
    conn = duckdb.connect(":memory:")
    conn.execute("INSTALL spatial; LOAD spatial;")

    with open(str(SCHEMAS_DIR / "config.yml")) as f:
        config = yaml.safe_load(f.read())

    os.makedirs(f"{DIRECTORY}/geocode", exist_ok=True)

    for yr in school_year or config["geocode"]:
        logger.info(f"processing {yr}")
        year_config = config["geocode"][yr]
        zip_path = Path(DIRECTORY) / "raw" / "edge" / url_filename(year_config["url"])
        dest_dir = Path("/tmp") / zip_path.stem
        recursive_unzip(zip_path, dest_dir=dest_dir)
        dbf_path = next(dest_dir.glob("**/*.dbf"))
        logger.info(f"Found DBF: {dbf_path}")

        columns = ",\n".join(
            f'"{col}" AS {alias}' for col, alias in year_config["mapping"].items()
        )
        conn.execute(f"""
        COPY (
            SELECT
                {columns},
                '20{yr[2:4]}-20{yr[4:6]}' AS school_year,
            FROM st_read('{dbf_path}')
            WHERE latitude IS NOT NULL AND longitude IS NOT NULL
            ORDER BY ncessch
        ) TO '{DIRECTORY}/geocode/edge_publicsch_{yr}.parquet' (
            FORMAT parquet,
            COMPRESSION snappy
        );
        """)


@cli.command(name="tiles")
def tiles():
    conn = duckdb.connect(":memory:")
    conn.execute("INSTALL spatial; LOAD spatial;")

    geojson_path = "/tmp/schools.geojsonseq"
    os.makedirs(f"{DIRECTORY}/tiles", exist_ok=True)

    conn.execute(f"""
    COPY (
        SELECT
            ncessch,
            sch_name,
            sch_level,
            school_year,
            ST_Point(longitude, latitude) AS geom,
        FROM '{DIRECTORY}/directory.parquet'
        WHERE school_year_no = 1 AND latitude IS NOT NULL
        ORDER BY ncessch
    ) TO '{geojson_path}' (FORMAT GDAL, DRIVER 'GeoJSONSeq');
    """)

    subprocess.run(
        [
            "tippecanoe",
            "--force",
            "--quiet",
            "--output",
            f"{DIRECTORY}/tiles/schools.pmtiles",
            "--layer",
            "schools",
            "--minimum-zoom",
            "0",
            "--maximum-zoom",
            "12",
            "--drop-rate",
            "1",
            "--drop-densest-as-needed",
            "--extend-zooms-if-still-dropping",
            geojson_path,
        ],
        check=True,
    )


@cli.command(name="districts")
def districts():
    conn = duckdb.connect(":memory:")
    conn.execute("INSTALL spatial; LOAD spatial; SET geometry_always_xy = true;")

    zips = sorted(Path(DIRECTORY).glob("raw/tiger/tl_*_*sd.zip"))
    logger.info(f"Reading {len(zips)} TIGER/Line school district files")
    reads = " UNION ALL ".join(
        f"SELECT GEOID, NAME, geom FROM st_read('/vsizip/{z}/{z.stem}.shp')"
        for z in zips
    )
    with open(str(SCHEMAS_DIR / "config.yml")) as f:
        config = yaml.safe_load(f.read())

    lea_reads = []
    for yr in MEMBERSHIP_ALL_YEARS:
        zip_path = (
            Path(DIRECTORY) / "raw" / "directory" / config["directory"][yr]["zip_name"]
        )
        csv = get_all_csvs_in_zip(zip_path)[0]
        clean_csv_to_utf8(csv)
        lea_reads.append(
            f"SELECT LEAID AS leaid, LEA_NAME AS name, '{yr}' AS yr FROM read_csv('{csv}', all_varchar = true)"
        )

    conn.execute(f"""
    CREATE TABLE districts AS
    SELECT leaid, coalesce(t.name, l.name) AS name, t.geom
    FROM (
        SELECT GEOID AS leaid, NAME AS name, geom
        FROM ({reads})
        WHERE NAME <> 'School District Not Defined'
    ) t
    FULL JOIN (
        SELECT leaid, name
        FROM ({" UNION ALL ".join(lea_reads)})
        QUALIFY ROW_NUMBER() OVER (PARTITION BY leaid ORDER BY yr DESC) = 1
    ) l USING (leaid)
    """)

    conn.execute(f"""
    COPY (
        SELECT
            leaid,
            name,
            ST_XMin(geom) AS xmin,
            ST_YMin(geom) AS ymin,
            ST_XMax(geom) AS xmax,
            ST_YMax(geom) AS ymax,
        FROM districts
        ORDER BY leaid
    ) TO '{DIRECTORY}/districts.parquet' (FORMAT parquet, COMPRESSION snappy);
    """)

    geojson_path = "/tmp/districts.geojsonseq"
    os.makedirs(f"{DIRECTORY}/tiles", exist_ok=True)
    conn.execute(f"""
    COPY (SELECT leaid, geom FROM districts WHERE geom IS NOT NULL ORDER BY leaid)
    TO '{geojson_path}' (FORMAT GDAL, DRIVER 'GeoJSONSeq');
    """)

    subprocess.run(
        [
            "tippecanoe",
            "--force",
            "--quiet",
            "--output",
            f"{DIRECTORY}/tiles/districts.pmtiles",
            "--layer",
            "districts",
            "--minimum-zoom",
            "0",
            "--maximum-zoom",
            "10",
            "--detect-shared-borders",
            "--no-tile-size-limit",
            "--no-feature-limit",
            geojson_path,
        ],
        check=True,
    )


@cli.command(name="membership")
@click.option(
    "-y",
    "--school-year",
    type=str,
    multiple=True,
    required=False,
)
def membership(school_year: list[str]):
    conn = duckdb.connect(":memory:")

    env = Environment(loader=FileSystemLoader(SQL_DIR), undefined=StrictUndefined)
    template = env.get_template("membership.sql")

    with open(str(SCHEMAS_DIR / "config.yml")) as f:
        config = yaml.safe_load(f.read())

    for yr in school_year or config["membership"]:
        logger.info(f"processing {yr}")
        year_config = config["membership"][yr]
        table_name = year_config["table_name"]

        assert DIRECTORY is not None and os.path.exists(DIRECTORY), (
            f"Directory {DIRECTORY} does not exist"
        )
        source = source_relation("membership", yr, config)

        data_prep_sql = template.render(
            source=source,
            mapping=year_config["mapping"],
            asian_includes_pacific_islander=year_config.get(
                "asian_includes_pacific_islander", False
            ),
            totals_only=year_config.get("totals_only", False),
        )
        sql = f"CREATE OR REPLACE TABLE {table_name} AS\n{data_prep_sql}"
        conn.execute(sql)

        write_hive_partition_sql = f"""
        COPY (
            SELECT
                * EXCLUDE(total_indicator, dms_flag),
                -- Example `020000100206` is state=02 alaska, district_id=00001, full leaid is `0200001`
                substr(ncessch, 1, 7) as leaid,
                substr(ncessch, 1, 2) as state_leaid,
            FROM {table_name}
            -- It's really hard for users to know that the data contains both aggregates
            -- and raw counts. To provide more analysis ready data, let's normalize the
            -- student_count column
            WHERE race_ethnicity <> 'No Category Codes'
                AND grade <> 'No Category Codes'
                AND sex <> 'No Category Codes'
                AND dms_flag = 'Reported'\
            -- Ordering should help with predicate pushdown in order of most queried for attributes
            ORDER BY ncessch, grade, race_ethnicity, sex
        ) TO '{DIRECTORY}/membership' (
            FORMAT parquet,
            PARTITION_BY (school_year, state_leaid),
            OVERWRITE_OR_IGNORE,
            COMPRESSION snappy
        );
        """
        conn.execute(write_hive_partition_sql)


@cli.command(name="frl")
@click.option("-y", "--school-year", type=str, multiple=True, required=False)
def frl(school_year: list[str]):
    conn = duckdb.connect(":memory:")

    env = Environment(loader=FileSystemLoader(SQL_DIR), undefined=StrictUndefined)
    template = env.get_template("frl.sql")

    with open(str(SCHEMAS_DIR / "config.yml")) as f:
        config = yaml.safe_load(f.read())

    os.makedirs(f"{DIRECTORY}/frl", exist_ok=True)

    for yr in school_year or config["frl"]:
        logger.info(f"processing {yr}")
        year_config = config["frl"][yr]
        source = source_relation("frl", yr, config, ", sample_size=-1")
        data_prep_sql = template.render(source=source, mapping=year_config["mapping"])
        conn.execute(f"""
        COPY ({data_prep_sql}) TO '{DIRECTORY}/frl/{year_config["table_name"]}.parquet' (
            FORMAT parquet,
            COMPRESSION snappy
        );
        """)

    conn.execute(f"""
    COPY (
        SELECT
            *,
            substr(ncessch, 1, 7) AS leaid,
            substr(ncessch, 1, 2) AS state_leaid,
        FROM read_parquet('{DIRECTORY}/frl/*.parquet', union_by_name = true)
        WHERE school_year IS NOT NULL
        ORDER BY ncessch, school_year
    ) TO '{DIRECTORY}/frl.parquet' (FORMAT parquet, COMPRESSION snappy);
    """)


@cli.command(name="catalog")
def catalog():
    files = sorted(
        Path(DIRECTORY).glob("membership/school_year=*/state_leaid=*/*.parquet")
    )
    urls = [f"{DATA_URL}/{f.relative_to(DIRECTORY)}" for f in files]
    school_years = sorted(
        {f.parent.parent.name.split("=")[1] for f in files}, reverse=True
    )
    logger.info(
        f"Cataloging {len(files)} membership files across {len(school_years)} years"
    )

    catalog_path = Path(DIRECTORY) / "catalog.duckdb"
    catalog_path.unlink(missing_ok=True)
    conn = duckdb.connect(str(catalog_path))
    conn.execute(f"""
    CREATE VIEW membership AS
    SELECT * FROM read_parquet(
        {urls},
        hive_partitioning = true,
        hive_types = {{'school_year': VARCHAR, 'state_leaid': VARCHAR}}
    )
    """)
    conn.execute(
        "CREATE TABLE school_years AS SELECT unnest($1::VARCHAR[]) AS school_year",
        [school_years],
    )
    conn.execute(f"""
    CREATE VIEW directory AS
    SELECT * FROM read_parquet('{DATA_URL}/directory.parquet')
    """)
    geocode_urls = [
        f"{DATA_URL}/{f.relative_to(DIRECTORY)}"
        for f in sorted(Path(DIRECTORY).glob("geocode/*.parquet"))
    ]
    conn.execute(f"""
    CREATE VIEW frl AS
    SELECT * FROM read_parquet('{DATA_URL}/frl.parquet')
    """)
    conn.execute(f"""
    CREATE VIEW geocode AS
    SELECT * FROM read_parquet({geocode_urls})
    """)
    conn.close()


if __name__ == "__main__":
    cli()
