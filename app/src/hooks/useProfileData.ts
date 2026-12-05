import {useState, useEffect} from 'react';
import {
  dataService,
  type MembershipQueryOptions,
  type SchoolSummary,
  type DistrictSummary,
  YearNotAvailableError,
} from '../services/dataService';
import {useDuckDB} from './useDuckDB';

export interface ProfileData {
  summary: SchoolSummary | DistrictSummary | null;
  membershipData: any[];
  membershipSQL: string;
  isLoading: boolean;
  error: string | null;
  yearNotAvailable: boolean;
  requestedYear?: string;
  availableYears?: string[];
}

export function useProfileData(
  entityType: 'district' | 'school',
  entityCode: string,
  options: MembershipQueryOptions = {}
): ProfileData {
  const [summary, setSummary] = useState<SchoolSummary | DistrictSummary | null>(null);
  const [membershipData, setMembershipData] = useState<any[]>([]);
  const [membershipSQL, setMembershipSQL] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [yearNotAvailable, setYearNotAvailable] = useState(false);
  const [requestedYear, setRequestedYear] = useState<string | undefined>();
  const [availableYears, setAvailableYears] = useState<string[] | undefined>();
  const {isInitialized, error: dbError} = useDuckDB();

  useEffect(() => {
    if (!entityCode) {
      setIsLoading(false);
      return;
    }

    if (!isInitialized || !options.schoolYear) {
      return; // Wait for DuckDB to be initialized
    }

    if (dbError) {
      setError(`Database error: ${dbError}`);
      setIsLoading(false);
      return;
    }

    loadProfileData();
  }, [entityType, entityCode, isInitialized, dbError, JSON.stringify(options)]);

  const loadProfileData = async () => {
    setIsLoading(true);
    setError(null);
    setYearNotAvailable(false);
    setRequestedYear(undefined);
    setAvailableYears(undefined);

    try {
      // Load summary and membership data together (both are fast queries)
      if (entityType === 'school') {
        const [summaryData, membershipResults] = await Promise.all([
          dataService.getSchoolSummary(entityCode, options),
          dataService.querySchoolMembership(entityCode, options),
        ]);
        setSummary(summaryData);
        setMembershipData(membershipResults.rows);
        setMembershipSQL(membershipResults.sql);
      } else if (entityType === 'district') {
        const [summaryData, membershipResults] = await Promise.all([
          dataService.getDistrictSummary(entityCode, options),
          dataService.queryDistrictMembership(entityCode, options),
        ]);
        setSummary(summaryData);
        setMembershipData(membershipResults.rows);
        setMembershipSQL(membershipResults.sql);
      }
    } catch (err) {
      if (err instanceof YearNotAvailableError) {
        setYearNotAvailable(true);
        setRequestedYear(err.requestedYear);
        setAvailableYears(err.availableYears);
        setError(`Year ${err.requestedYear} not available`);
      } else {
        const errorMessage = err instanceof Error ? err.message : 'Failed to load profile data';
        setError(errorMessage);
      }
      console.error('Profile data loading error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return {
    summary,
    membershipData,
    membershipSQL,
    isLoading,
    error,
    yearNotAvailable,
    requestedYear,
    availableYears,
  };
}
