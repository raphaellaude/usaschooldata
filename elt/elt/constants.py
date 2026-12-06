import os
from pathlib import Path

PARENT_DIR = Path(__file__).parent.parent
SQL_DIR = PARENT_DIR / "sql"
SCHEMAS_DIR = PARENT_DIR / "schemas"

DIRECTORY = os.environ.get("DIRECTORY", str(PARENT_DIR.parent / "data"))
BUCKET_NAME = os.environ.get("BUCKET_NAME")
DATA_URL = os.environ.get("DATA_URL", "https://data.usaschooldata.org")
MEMBERSHIP_PREFIX_FORMAT = "membership/year={year}/state={state}/ccd_sch.parquet"

IO_TYPE = "file"
