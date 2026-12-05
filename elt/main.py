import logging
import os
import subprocess
from pathlib import Path

import click
import duckdb
import yaml
from jinja2 import Environment, FileSystemLoader, StrictUndefined

from elt.constants import (
    DATA_URL,
    DIRECTORY,
    GEOCODE_ALL_YEARS,
    MEMBERSHIP_ALL_YEARS,
    SCHEMAS_DIR,
    SQL_DIR,
)
from elt.utils import clean_csv_to_utf8, get_all_csvs_in_zip, recursive_unzip

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@click.group()
def cli():
    pass


@cli.command(name="directory")
@click.option(
    "-y",
    "--school-year",
    type=str,
    multiple=True,
    default=MEMBERSHIP_ALL_YEARS,
    required=False,
)
def directory(school_year: list[str]):
    conn = duckdb.connect(":memory:")

    env = Environment(loader=FileSystemLoader(SQL_DIR), undefined=StrictUndefined)
    template = env.get_template("directory.sql")

    with open(str(SCHEMAS_DIR / "config.yml")) as f:
        config = yaml.safe_load(f.read())

    for yr in school_year:
        logger.info(f"processing {yr}")
        year_config = config["directory"][yr]
        table_name = year_config["table_name"]
        zip_name = year_config["zip_name"]

        assert DIRECTORY is not None and os.path.exists(DIRECTORY), (
            f"Directory {DIRECTORY} does not exist"
        )
        source_data_directory = Path(DIRECTORY) / "raw" / "directory"

        zip_path = source_data_directory / zip_name
        logger.info(f"Processing zip file: {zip_path}")
        csvs = get_all_csvs_in_zip(zip_path)
        file_path = csvs[0]
        clean_csv_to_utf8(file_path)
        logger.info(f"Found CSV: {file_path}")

        data_prep_sql = template.render(
            file_path=file_path, school_year=yr, mapping=year_config["mapping"]
        )
        sql = f"CREATE OR REPLACE TABLE {table_name} AS\n{data_prep_sql}"
        conn.execute(sql)

        write_sql_template = f"""
        COPY (
            SELECT
                *,
                substr(ncessch, 1, 8) as leaid,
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
            FROM '{DIRECTORY}/directory/*.parquet' d
            LEFT JOIN '{DIRECTORY}/geocode/*.parquet' g USING (ncessch)
            QUALIFY ROW_NUMBER() OVER (
                PARTITION BY d.ncessch, d.school_year
                ORDER BY abs(left(d.school_year, 4)::INT - left(g.school_year, 4)::INT), g.school_year DESC
            ) = 1
        )
        ORDER BY school_year DESC, ncessch
    ) TO '{DIRECTORY}/directory.parquet'
    """
    conn.execute(combine_sql)


@cli.command(name="geocode")
@click.option(
    "-y",
    "--school-year",
    type=str,
    multiple=True,
    default=GEOCODE_ALL_YEARS,
    required=False,
)
def geocode(school_year: list[str]):
    conn = duckdb.connect(":memory:")
    conn.execute("INSTALL spatial; LOAD spatial;")

    with open(str(SCHEMAS_DIR / "config.yml")) as f:
        config = yaml.safe_load(f.read())

    os.makedirs(f"{DIRECTORY}/geocode", exist_ok=True)

    for yr in school_year:
        logger.info(f"processing {yr}")
        year_config = config["geocode"][yr]
        zip_path = Path(DIRECTORY) / "raw" / "edge" / year_config["zip_name"]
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
    default=MEMBERSHIP_ALL_YEARS,
    required=False,
)
def membership(school_year: list[str]):
    conn = duckdb.connect(":memory:")

    env = Environment(loader=FileSystemLoader(SQL_DIR), undefined=StrictUndefined)
    template = env.get_template("membership.sql")

    with open(str(SCHEMAS_DIR / "config.yml")) as f:
        config = yaml.safe_load(f.read())

    for yr in school_year:
        logger.info(f"processing {yr}")
        year_config = config["membership"][yr]
        table_name = year_config["table_name"]
        zip_name = year_config["zip_name"]

        assert DIRECTORY is not None and os.path.exists(DIRECTORY), (
            f"Directory {DIRECTORY} does not exist"
        )
        source_data_directory = Path(DIRECTORY) / "raw" / "membership"

        zip_path = source_data_directory / zip_name
        logger.info(f"Processing zip file: {zip_path}")
        csvs = get_all_csvs_in_zip(zip_path)
        file_path = csvs[0]
        clean_csv_to_utf8(file_path)
        logger.info(f"Found CSV: {file_path}")

        data_prep_sql = template.render(
            file_path=file_path, school_year=yr, mapping=year_config["mapping"]
        )
        sql = f"CREATE OR REPLACE TABLE {table_name} AS\n{data_prep_sql}"
        conn.execute(sql)

        write_hive_partition_sql = f"""
        COPY (
            SELECT
                * EXCLUDE(total_indicator, dms_flag),
                -- Example `020000100206` is state=02 alaska, district_id=00001, full leaid is `0200001`
                substr(ncessch, 1, 8) as leaid,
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
    CREATE VIEW geocode AS
    SELECT * FROM read_parquet({geocode_urls})
    """)
    conn.close()


if __name__ == "__main__":
    cli()
