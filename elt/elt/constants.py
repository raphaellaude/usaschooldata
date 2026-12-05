import os
from pathlib import Path

PARENT_DIR = Path(__file__).parent.parent
SQL_DIR = PARENT_DIR / "sql"
SCHEMAS_DIR = PARENT_DIR / "schemas"

MEMBERSHIP_ALL_YEARS = [
    "sy2425",
    "sy2324",
    "sy2223",
    "sy2122",
    "sy2021",
    "sy1920",
    "sy1819",
    "sy1718",
    "sy1617",
    "sy1516",
    "sy1415",
]
GEOCODE_ALL_YEARS = [yr for yr in MEMBERSHIP_ALL_YEARS if yr != "sy1415"]
DIRECTORY = os.environ.get("DIRECTORY", str(PARENT_DIR.parent / "data"))
BUCKET_NAME = os.environ.get("BUCKET_NAME")
DATA_URL = os.environ.get("DATA_URL", "https://data.usaschooldata.org")
MEMBERSHIP_PREFIX_FORMAT = "membership/year={year}/state={state}/ccd_sch.parquet"

IO_TYPE = "file"
