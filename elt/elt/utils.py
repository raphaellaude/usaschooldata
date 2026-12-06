import re
import shutil
import subprocess
from pathlib import Path
from zipfile import ZipFile

import duckdb

from elt.constants import DIRECTORY


def clean_csv_to_utf8(
    input_file: str | Path, output_file: str | None = None, replace: bool = True
) -> None:
    """
    Remove non-UTF8 characters from a CSV file and save it as UTF-8.
    """
    if output_file is None:
        local_file_path = Path(input_file)
        output_file = "/tmp/" + local_file_path.stem + "utf8.csv"

    with (
        open(input_file, "rb") as infile,
        open(output_file, "w", encoding="utf-8", newline="") as outfile,
    ):
        for line_bytes in infile:
            try:
                line_str = line_bytes.decode("utf-8")
            except UnicodeDecodeError:
                line_str = line_bytes.decode("utf-8", errors="ignore")
            outfile.write(line_str)

    if replace:
        Path(input_file).unlink()
        shutil.move(output_file, input_file)


def recursive_unzip(
    local_file_path: str | Path, dest_dir: str | Path | None = None
) -> None:
    """
    Unzips a file and recursively unzips any zips found within the unzipped directory.
    Attempts to use Python's zipfile first, then falls back to 7z if that fails.

    Args:
        local_file_path: Path to the file to be unzipped.
        dest_dir: Destination directory for extraction. If None, extracts to
                  a directory named after the zip file (without extension) in
                  the same location as the zip file.

    Raises:
        Exception: If both zipfile and 7z extraction attempts fail.
    """
    local_file_path = Path(local_file_path)

    if dest_dir is None:
        unzipped_dir = local_file_path.parent / local_file_path.stem
    else:
        unzipped_dir = Path(dest_dir)

    unzipped_dir.mkdir(parents=True, exist_ok=True)

    try:
        with ZipFile(local_file_path) as zip_file:
            zip_file.extractall(unzipped_dir)
    except Exception as e:  # noqa: BLE001
        try:
            _ = subprocess.run(
                ["7z", "x", str(local_file_path), f"-o{unzipped_dir}", "-y"],
                capture_output=True,
                text=True,
                check=True,
            )
        except (subprocess.CalledProcessError, FileNotFoundError) as e7z:
            raise RuntimeError(
                f"Failed to unzip {local_file_path}. Zipfile error: {e}. 7z error: {e7z}"
            ) from e7z

    for nested_zip in unzipped_dir.rglob("*.zip"):
        recursive_unzip(nested_zip)


def get_all_csvs_in_zip(zip_file_path: str | Path) -> list[Path]:
    """
    Returns a list of all CSV files found within a zip file.

    Args:
        zip_file_path: Path to the zip file.

    Returns:
        List of Path objects representing the CSV files found within the zip file.
    """
    zip_file_path = Path(zip_file_path)

    dest_dir = Path("/tmp/" + str(zip_file_path.stem))
    recursive_unzip(zip_file_path, dest_dir=dest_dir)

    csvs = list(dest_dir.glob("**/*.csv"))
    # In some cases, txts are used in place of CSVs (e.g. 2014-15 membership)
    csvs += list(dest_dir.glob("**/*.txt"))

    return csvs


def source_relation(dataset: str, yr: str, config: dict, csv_options: str = "") -> str:
    if yr not in config["universe"]:
        url = config[dataset][yr]["url"]
        csv = get_all_csvs_in_zip(
            Path(DIRECTORY) / "raw" / dataset / url_filename(url)
        )[0]
        clean_csv_to_utf8(csv)
        return f"read_csv('{csv}'{csv_options})"

    out = Path("/tmp/universe") / f"{yr}.parquet"
    if out.exists():
        return f"read_parquet('{out}')"

    universe_config = config["universe"][yr]
    raw_dir = Path(DIRECTORY) / "raw" / "universe"
    files = []
    for url in universe_config["urls"]:
        zip_path = raw_dir / url_filename(url)
        dest_dir = Path("/tmp") / zip_path.stem
        recursive_unzip(zip_path, dest_dir=dest_dir)
        for f in dest_dir.rglob("*"):
            if f.suffix.lower() in (".dat", ".txt"):
                f.write_text(
                    f.read_bytes().decode("cp1252", errors="replace"), encoding="utf-8"
                )
                files.append(str(f))

    conn = duckdb.connect(":memory:")
    if "layout_url" in universe_config:
        layout = (raw_dir / url_filename(universe_config["layout_url"])).read_bytes()
        positions = re.findall(
            r"^([A-Z][A-Z0-9_]*)\s+(?:A?N\s+)?(\d+)\s*[-\s]\s*(\d+)",
            layout.decode("cp1252", errors="replace"),
            re.MULTILINE,
        )
        source = (
            f"read_csv({files}, columns={{'line': 'VARCHAR'}}, delim='\x01', header=false, "
            "quote='', escape='')"
        )
        columns = [
            (
                name,
                f"nullif(trim(substr(line, {start}, {int(end) - int(start) + 1})), '')",
            )
            for name, start, end in positions
        ]
    else:
        source = f"read_csv({files}, delim='\t', header=true, all_varchar=true)"
        columns = [
            (name, f'"{name}"') for name in conn.sql(f"FROM {source} LIMIT 0").columns
        ]

    selects = {}
    for name, expr in columns:
        selects.setdefault(name.removesuffix(universe_config.get("suffix", "")), expr)

    start_year = int(yr[2:4]) + (1900 if int(yr[2:4]) > 50 else 2000)
    out.parent.mkdir(parents=True, exist_ok=True)
    conn.execute(f"""
    COPY (
        SELECT
            '{start_year}-{start_year + 1}' AS SCHOOL_YEAR,
            {", ".join(f'{expr} AS "{name}"' for name, expr in selects.items())}
        FROM {source}
    ) TO '{out}' (FORMAT parquet)
    """)
    return f"read_parquet('{out}')"


def url_filename(url: str) -> str:
    return url.rsplit("/", 1)[-1]
