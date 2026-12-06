import {useState, useEffect} from 'react';
import {duckDBService} from '../services/duckdb';
import {DEFAULT_SCHOOL_YEAR} from '../constants';

const SY_STATUS_VALUES = [
  'Open', // 1
  'Closed', // 2
  'New', // 3
  'Added', // 4
  'Changed Boundary/Agency', // 5
  'Inactive', // 6
  'Future', // 7
  'Reopened', // 8
];

const SCH_TYPE_VALUES = [
  'Regular School', // 1
  'Special Education School', // 2
  'Career and Technical School', // 3
  'Alternative Education School', // 4
];

export interface SchoolDirectoryInfo {
  ncessch: string;
  sch_name: string;
  school_year: string;
  sch_level: string;
  sch_type: string;
  sy_status: string;
  sy_status_updated: string;
  charter: string;
  state_code: string;
  state_leaid: string;
  lea_name?: string | null;
  street_address?: string | null;
  city?: string | null;
  zip_code?: string | null;
  county_name?: string | null;
  latitude: number | null;
  longitude: number | null;
  bounds: [number, number, number, number] | null;
  grade_pk?: string | number | null;
  grade_kg?: string | number | null;
  grade_01?: string | number | null;
  grade_02?: string | number | null;
  grade_03?: string | number | null;
  grade_04?: string | number | null;
  grade_05?: string | number | null;
  grade_06?: string | number | null;
  grade_07?: string | number | null;
  grade_08?: string | number | null;
  grade_09?: string | number | null;
  grade_10?: string | number | null;
  grade_11?: string | number | null;
  grade_12?: string | number | null;
  grade_13?: string | number | null;
  grade_ug?: string | number | null;
  grade_ae?: string | number | null;
  [key: string]: string | number | number[] | null | undefined;
}

export function useSchoolDirectory(ncessch: string | undefined, schoolYear: string | undefined) {
  const [directoryInfo, setDirectoryInfo] = useState<SchoolDirectoryInfo | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dataDirectory = import.meta.env.VITE_DATA_DIRECTORY || '/path/to/data';

  useEffect(() => {
    // Reset state when inputs change
    setDirectoryInfo(null);
    setError(null);

    // Don't fetch if we don't have required parameters
    if (!ncessch) {
      return;
    }

    async function fetchDirectoryInfo() {
      // Double-check parameters inside async function
      if (!ncessch) {
        return;
      }

      setIsLoading(true);
      try {
        // Query the directory parquet file directly for this school and year
        // Don't assume the local table exists
        const code = ncessch.replace(/'/g, "''");
        const query =
          ncessch.length === 12
            ? `
          SELECT *, longitude AS xmin, latitude AS ymin, longitude AS xmax, latitude AS ymax
          FROM read_parquet('${dataDirectory}/directory.parquet')
          WHERE ncessch = '${code}'
            AND ${schoolYear ? `school_year = '${schoolYear.replace(/'/g, "''")}'` : 'school_year_no = 1'}
          LIMIT 1
        `
            : `
          SELECT
            d.name AS sch_name,
            coalesce(d.xmin, s.xmin) AS xmin,
            coalesce(d.ymin, s.ymin) AS ymin,
            coalesce(d.xmax, s.xmax) AS xmax,
            coalesce(d.ymax, s.ymax) AS ymax
          FROM (
            SELECT
              min(longitude) AS xmin,
              min(latitude) AS ymin,
              max(longitude) AS xmax,
              max(latitude) AS ymax
            FROM read_parquet('${dataDirectory}/directory.parquet')
            WHERE starts_with(ncessch, '${code}')
              AND school_year = '${(schoolYear || DEFAULT_SCHOOL_YEAR).replace(/'/g, "''")}'
          ) s
          LEFT JOIN read_parquet('${dataDirectory}/districts.parquet') d ON d.leaid = '${code}'
        `;

        const table = await duckDBService.query(query);
        const bounds = ['xmin', 'ymin', 'xmax', 'ymax'].map(column =>
          duckDBService.getScalarValue(table, 0, column)
        );

        const results = {
          sch_name: duckDBService.getScalarValue(table, 0, 'sch_name'),
          ncessch: duckDBService.getScalarValue(table, 0, 'ncessch'),
          school_year: duckDBService.getScalarValue(table, 0, 'school_year'),
          sch_level: duckDBService.getScalarValue(table, 0, 'sch_level'),
          sch_type: SCH_TYPE_VALUES[duckDBService.getScalarValue(table, 0, 'sch_type') - 1],
          sy_status: SY_STATUS_VALUES[duckDBService.getScalarValue(table, 0, 'sy_status') - 1],
          sy_status_updated:
            SY_STATUS_VALUES[duckDBService.getScalarValue(table, 0, 'sy_status_updated') - 1],
          charter: duckDBService.getScalarValue(table, 0, 'charter'),
          state_code: duckDBService.getScalarValue(table, 0, 'state_code'),
          state_leaid: duckDBService.getScalarValue(table, 0, 'state_leaid'),
          lea_name: duckDBService.getScalarValue(table, 0, 'lea_name'),
          street_address: duckDBService.getScalarValue(table, 0, 'street_address'),
          city: duckDBService.getScalarValue(table, 0, 'city'),
          zip_code: duckDBService.getScalarValue(table, 0, 'zip_code'),
          county_name: duckDBService.getScalarValue(table, 0, 'county_name'),
          latitude: duckDBService.getScalarValue(table, 0, 'latitude'),
          longitude: duckDBService.getScalarValue(table, 0, 'longitude'),
          bounds: bounds.every(value => value != null) ? bounds : null,
          grade_pk: duckDBService.getScalarValue(table, 0, 'grade_pk'),
          grade_kg: duckDBService.getScalarValue(table, 0, 'grade_kg'),
          grade_01: duckDBService.getScalarValue(table, 0, 'grade_01'),
          grade_02: duckDBService.getScalarValue(table, 0, 'grade_02'),
          grade_03: duckDBService.getScalarValue(table, 0, 'grade_03'),
          grade_04: duckDBService.getScalarValue(table, 0, 'grade_04'),
          grade_05: duckDBService.getScalarValue(table, 0, 'grade_05'),
          grade_06: duckDBService.getScalarValue(table, 0, 'grade_06'),
          grade_07: duckDBService.getScalarValue(table, 0, 'grade_07'),
          grade_08: duckDBService.getScalarValue(table, 0, 'grade_08'),
          grade_09: duckDBService.getScalarValue(table, 0, 'grade_09'),
          grade_10: duckDBService.getScalarValue(table, 0, 'grade_10'),
          grade_11: duckDBService.getScalarValue(table, 0, 'grade_11'),
          grade_12: duckDBService.getScalarValue(table, 0, 'grade_12'),
          grade_13: duckDBService.getScalarValue(table, 0, 'grade_13'),
          grade_ug: duckDBService.getScalarValue(table, 0, 'grade_ug'),
          grade_ae: duckDBService.getScalarValue(table, 0, 'grade_ae'),
        } as SchoolDirectoryInfo;

        if (results) {
          setDirectoryInfo(results);
        } else {
          setDirectoryInfo(null);
        }
      } catch (err) {
        console.error('Error fetching directory info:', err);
        setError(err instanceof Error ? err.message : 'Failed to fetch directory information');
        setDirectoryInfo(null);
      } finally {
        setIsLoading(false);
      }
    }

    fetchDirectoryInfo();
  }, [ncessch, schoolYear, dataDirectory]);

  return {
    directoryInfo,
    isLoading,
    error,
  };
}
