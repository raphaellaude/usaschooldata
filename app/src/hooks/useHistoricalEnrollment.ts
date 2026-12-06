import {useState, useEffect} from 'react';
import {dataService, type FrlYear} from '../services/dataService';
import {useDuckDB} from './useDuckDB';

export type BreakdownType = 'none' | 'race_ethnicity' | 'sex' | 'frl';

export interface HistoricalEnrollmentData {
  byYear: {school_year: string; total_enrollment: number}[];
  byRaceEthnicity: {
    school_year: string;
    white: number;
    black: number;
    hispanic: number;
    asian: number;
    asian_pacific_islander: number;
    native_american: number;
    pacific_islander: number;
    multiracial: number;
    not_reported: number;
  }[];
  bySex: {school_year: string; male: number; female: number; not_reported: number}[];
  frlByYear: FrlYear[];
  sql: Record<BreakdownType, string>;
  schoolYears: string[];
  yearRange: [string, string] | null;
  setYearRange: (range: [string, string]) => void;
  isLoading: boolean;
  isFetching: boolean;
  error: string | null;
  isTableReady: boolean;
}

/**
 * Hook for fetching historical enrollment data for a school or district
 * Creates a historical membership table on mount and provides data for different breakdowns
 *
 * @param ncesCode - The NCES school (NCESSCH) or district (LEAID) code
 * @param enabled - Whether to start loading data (default: true). Set to false to defer loading.
 */
export function useHistoricalEnrollment(
  ncesCode: string,
  enabled: boolean = true,
  selectedYear?: string
): HistoricalEnrollmentData {
  const [byYear, setByYear] = useState<{school_year: string; total_enrollment: number}[]>([]);
  const [byRaceEthnicity, setByRaceEthnicity] = useState<
    {
      school_year: string;
      white: number;
      black: number;
      hispanic: number;
      asian: number;
      asian_pacific_islander: number;
      native_american: number;
      pacific_islander: number;
      multiracial: number;
      not_reported: number;
    }[]
  >([]);
  const [bySex, setBySex] = useState<
    {school_year: string; male: number; female: number; not_reported: number}[]
  >([]);
  const [frlByYear, setFrlByYear] = useState<FrlYear[]>([]);
  const [sql, setSQL] = useState<Record<BreakdownType, string>>({
    none: '',
    race_ethnicity: '',
    sex: '',
    frl: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [schoolYears, setSchoolYears] = useState<string[]>([]);
  const [yearRange, setYearRange] = useState<[string, string] | null>(null);
  const [readyFor, setReadyFor] = useState<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [isFetching, setIsFetching] = useState(false);
  const {isInitialized, error: dbError} = useDuckDB();
  const ready = readyFor === ncesCode && isInitialized && !dbError;

  useEffect(() => {
    if (enabled && ncesCode) setReadyFor(ncesCode);
  }, [enabled, ncesCode]);

  useEffect(() => {
    if (!isInitialized) return;
    dataService
      .getSchoolYears()
      .then(years => setSchoolYears([...years].reverse()))
      .catch(err => console.error('Failed to load school years:', err));
  }, [isInitialized]);

  useEffect(() => {
    if (schoolYears.length === 0) return;
    const latest = schoolYears.length - 1;
    const selected = selectedYear ? schoolYears.indexOf(selectedYear) : -1;
    setYearRange([
      schoolYears[Math.max(0, (selected < 0 ? latest : selected) - 9)],
      schoolYears[latest],
    ]);
  }, [schoolYears, selectedYear, ncesCode]);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setFrlByYear([]);
    dataService
      .getFrlByYear(ncesCode)
      .then(data => {
        if (cancelled) return;
        setFrlByYear(data.rows);
        setSQL(prev => ({...prev, frl: data.sql}));
      })
      .catch(err => console.error('Failed to load lunch program data:', err));
    return () => {
      cancelled = true;
    };
  }, [ready, ncesCode]);

  useEffect(() => {
    if (!ready || !yearRange) return;
    let cancelled = false;
    setIsFetching(true);
    const timer = setTimeout(
      async () => {
        setError(null);
        try {
          const years = schoolYears.filter(y => y >= yearRange[0] && y <= yearRange[1]);
          await dataService.loadMembershipHistory(ncesCode, years);
          const [yearData, raceData, sexData] = await Promise.all([
            dataService.getHistoricalEnrollmentByYear(ncesCode, years),
            dataService.getHistoricalEnrollmentByRaceEthnicity(ncesCode, years),
            dataService.getHistoricalEnrollmentBySex(ncesCode, years),
          ]);
          if (cancelled) return;
          setByYear(yearData.rows);
          setByRaceEthnicity(raceData.rows);
          setBySex(sexData.rows);
          setSQL(prev => ({
            ...prev,
            none: yearData.sql,
            race_ethnicity: raceData.sql,
            sex: sexData.sql,
          }));
          setError(null);
          setLoadedFor(ncesCode);
          setIsFetching(false);
        } catch (err) {
          if (cancelled) return;
          setIsFetching(false);
          setError(
            err instanceof Error ? err.message : 'Failed to load historical enrollment data'
          );
          console.error('Historical enrollment loading error:', err);
        }
      },
      loadedFor === ncesCode ? 300 : 0
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ready, ncesCode, yearRange, schoolYears]);

  const isTableReady = loadedFor === ncesCode;
  const isLoading = Boolean(ncesCode) && !dbError && !error && !isTableReady;

  return {
    byYear,
    byRaceEthnicity,
    bySex,
    frlByYear,
    sql,
    schoolYears,
    yearRange,
    setYearRange,
    isLoading,
    isFetching,
    error: dbError ? `Database error: ${dbError}` : error,
    isTableReady,
  };
}
