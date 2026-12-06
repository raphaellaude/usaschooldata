import React from 'react';
import {Link as RouterLink, useParams, useSearchParams} from 'react-router-dom';
import {useDuckDB} from '../hooks/useDuckDB';
import {useProfileData} from '../hooks/useProfileData';
import {useSchoolDirectory} from '../hooks/useSchoolDirectory';
import {useHistoricalEnrollment} from '../hooks/useHistoricalEnrollment';
import {dataService} from '../services/dataService';
import DoughnutChart from './charts/DoughnutChart';
import BarChart from './charts/BarChart';
import HistoricalEnrollmentChart from './charts/HistoricalEnrollmentChart';
import CopyableWrapper from './CopyableWrapper';
import GradeBand from './GradeBand';
import {DEFAULT_SCHOOL_YEAR} from '../constants';
import {Link1Icon, ExternalLinkIcon} from '@radix-ui/react-icons';
import {Callout, Heading, Link, SectionHeading, Text} from '../design-system';
import {FRL_COLORS, SEX_COLORS} from '../design-system/charts';

const SchoolMap = React.lazy(() => import('./SchoolMap'));

export default function Profile() {
  const {id} = useParams<{
    id: string;
  }>();
  const [searchParams] = useSearchParams();
  const {isLoading: dbLoading, error: dbError, isInitialized} = useDuckDB();
  const urlYear = searchParams.get('year') || undefined;
  const [fallbackToDefault, setFallbackToDefault] = React.useState(false);
  const ncesCode = id?.length === 12 ? id : (id || '').slice(0, 7);

  const {
    directoryInfo,
    isLoading: directoryLoading,
    error: directoryError,
  } = useSchoolDirectory(ncesCode, fallbackToDefault ? DEFAULT_SCHOOL_YEAR : urlYear);

  const year = fallbackToDefault
    ? DEFAULT_SCHOOL_YEAR
    : urlYear ||
      (directoryInfo || directoryError
        ? directoryInfo?.school_year || DEFAULT_SCHOOL_YEAR
        : undefined);
  const entityType: 'district' | 'school' = ncesCode.length === 12 ? 'school' : 'district';
  const [gradeData, setGradeData] = React.useState<{
    rows: {grade: string; student_count: number}[];
    sql: string;
  }>({rows: [], sql: ''});
  const [copiedLink, setCopiedLink] = React.useState<string | null>(null);
  const summaryCardRef = React.useRef<HTMLDivElement>(null);
  const summaryColumnRef = React.useRef<HTMLDivElement>(null);

  const {
    summary,
    membershipData,
    membershipSQL,
    isLoading: dataLoading,
    error: dataError,
    yearNotAvailable,
    requestedYear,
    availableYears,
  } = useProfileData(entityType, ncesCode, {schoolYear: year});

  // Load historical enrollment data AFTER summary data loads
  // This prevents the slow historical query (which hits S3) from blocking fast summary queries
  // since DuckDB WASM executes queries serially
  const historicalEnrollmentData = useHistoricalEnrollment(
    ncesCode,
    !dataLoading && !directoryLoading, // Only start loading after summary and directory complete
    year
  );

  // Handle automatic fallback to default year when requested year is not available
  React.useEffect(() => {
    if (yearNotAvailable && requestedYear !== DEFAULT_SCHOOL_YEAR && !fallbackToDefault) {
      setFallbackToDefault(true);
    }
  }, [yearNotAvailable, requestedYear, fallbackToDefault]);

  // Load grade data for schools only
  React.useEffect(() => {
    if (entityType === 'school' && ncesCode && isInitialized && !dbError && !dataLoading) {
      loadGradeData();
    }
  }, [entityType, ncesCode, year, isInitialized, dbError, dataLoading]);

  const loadGradeData = async () => {
    try {
      const data = await dataService.getStudentsByGrade(ncesCode, {schoolYear: year});
      setGradeData(data);
    } catch (error) {
      console.error('Failed to load grade data:', error);
      setGradeData({rows: [], sql: ''});
    }
  };

  const copyLinkToClipboard = async (hash: string) => {
    try {
      const url = `${window.location.origin}${window.location.pathname}${window.location.search}${hash}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(hash);
      setTimeout(() => setCopiedLink(null), 2000);
    } catch (err) {
      console.error('Failed to copy link:', err);
    }
  };

  if (!id) {
    return <div>Invalid profile URL</div>;
  }

  // Don't show database initialization states - handle them transparently
  const isSystemReady = !dbLoading && !dbError && isInitialized;

  // Handle scrolling to hash anchor on initial load and when data finishes loading
  React.useEffect(() => {
    // Wait for data to finish loading before attempting to scroll
    if (!dataLoading && !directoryLoading && isSystemReady) {
      const hash = window.location.hash;
      if (hash) {
        // Use setTimeout to ensure the DOM has been updated with the content
        setTimeout(() => {
          const id = hash.replace('#', '');
          const element = document.getElementById(id);
          if (element) {
            element.scrollIntoView({behavior: 'smooth', block: 'start'});
          }
        }, 100);
      }
    }
  }, [dataLoading, directoryLoading, isSystemReady]);

  const renderOverview = () => {
    // Prepare grade data for the bar chart
    const gradeChartData = gradeData.rows.map(item => ({
      label: item.grade,
      value: item.student_count,
    }));

    return (
      <div>
        {summary ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div>
              <Heading as="h4" size="3" weight="medium" className="mb-4">
                Total enrollment
              </Heading>
              <div className="font-display text-7xl font-medium text-ink tabular-nums">
                {summary.totalEnrollment?.toLocaleString() || 'N/A'}
              </div>
            </div>

            {entityType === 'school' && gradeChartData.length > 0 && (
              <CopyableWrapper
                data={gradeChartData}
                filename="students-by-grade"
                className="lg:col-span-2"
                sql={gradeData.sql}
              >
                <div>
                  <Heading as="h4" size="3" weight="medium" className="mb-4">
                    Students by grade
                  </Heading>
                  <div className="h-[400px]">
                    <BarChart data={gradeChartData} />
                  </div>
                </div>
              </CopyableWrapper>
            )}
          </div>
        ) : (
          <p className="text-muted">No overview data available</p>
        )}
      </div>
    );
  };

  const renderDemographics = () => {
    if (!summary?.demographics) {
      return (
        <div>
          <SectionHeading id="demographics">Demographics</SectionHeading>
          <Text className="text-muted">No demographic data available</Text>
        </div>
      );
    }

    const allRaces = [
      'American Indian or Alaska Native',
      'Asian',
      'Black or African American',
      'Hispanic/Latino',
      'Native Hawaiian or Other Pacific Islander',
      'Two or more races',
      'White',
    ];

    const raceData = allRaces.map(race => ({
      label: race,
      value: (summary.demographics.byRaceEthnicity[race] as number) || 0,
    }));

    const sexData = Object.entries(summary.demographics.bySex).map(([label, value]) => ({
      label,
      value: value as number,
    }));

    return (
      <div>
        <SectionHeading id="demographics">Demographics</SectionHeading>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Sex Demographics - Doughnut Chart */}
          <CopyableWrapper data={sexData} filename="gender-demographics" sql={summary.sql}>
            <div>
              <Heading as="h4" size="3" weight="medium" className="mb-4">
                Sex
              </Heading>
              <div className="flex flex-col">
                <DoughnutChart data={sexData} width={280} height={240} colorMapping={SEX_COLORS} />
              </div>
            </div>
          </CopyableWrapper>

          {/* Race/Ethnicity Demographics - Bar Chart */}
          <CopyableWrapper
            data={raceData}
            filename="race-ethnicity-demographics"
            className="lg:col-span-2"
            sql={summary.sql}
          >
            <div>
              <Heading as="h4" size="3" weight="medium" className="mb-4">
                Race & ethnicity
              </Heading>
              <div className="h-[300px]">
                <BarChart data={raceData} />
              </div>
            </div>
          </CopyableWrapper>
        </div>
      </div>
    );
  };

  const renderLunch = () => {
    const frl = historicalEnrollmentData.frlByYear.find(d => d.school_year === year);
    const totalEnrollment = summary?.totalEnrollment ?? 0;
    const lunchData =
      frl?.eligible != null
        ? [
            {label: 'Free lunch', value: frl.free_lunch ?? 0},
            {label: 'Reduced-price lunch', value: frl.reduced_price_lunch ?? 0},
            {
              label: 'Free or reduced-price, not split',
              value: frl.free_or_reduced_not_split ?? 0,
            },
            {label: 'Other students', value: Math.max(0, totalEnrollment - frl.eligible)},
          ]
        : [];

    return (
      <div>
        <SectionHeading id="lunch">Free & Reduced-Price Lunch</SectionHeading>
        {frl?.eligible != null ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div>
              <Heading as="h4" size="3" weight="medium" className="mb-4">
                Eligible students
              </Heading>
              <div className="font-display text-7xl font-medium text-ink tabular-nums">
                {totalEnrollment > 0
                  ? `${Math.round((frl.eligible / totalEnrollment) * 100)}%`
                  : frl.eligible.toLocaleString()}
              </div>
              <p className="mt-2 text-muted">
                {frl.eligible.toLocaleString()} students eligible for free or reduced-price lunch
              </p>
              {frl.direct_certification != null && (
                <p className="mt-2 text-muted">
                  {frl.direct_certification.toLocaleString()} students directly certified
                </p>
              )}
            </div>
            <CopyableWrapper
              data={lunchData}
              filename="lunch-eligibility"
              sql={historicalEnrollmentData.sql.frl}
              className="lg:col-span-2"
            >
              <div>
                <Heading as="h4" size="3" weight="medium" className="mb-4">
                  Lunch eligibility
                </Heading>
                <DoughnutChart
                  data={lunchData}
                  width={280}
                  height={240}
                  colorMapping={FRL_COLORS}
                />
              </div>
            </CopyableWrapper>
          </div>
        ) : historicalEnrollmentData.isLoading ? (
          <p className="animate-pulse text-subtle">Loading lunch program data...</p>
        ) : (
          <p className="text-muted">No lunch program data reported for {year}</p>
        )}
      </div>
    );
  };

  const renderRawData = () => (
    <div>
      <SectionHeading id="data">Raw Membership Data</SectionHeading>
      {membershipData.length > 0 ? (
        <div>
          <CopyableWrapper data={membershipData} filename="membership-data" sql={membershipSQL}>
            <p className="mb-4 text-muted">Showing {membershipData.length} records</p>
            <div className="border border-rule bg-white">
              <div className="max-h-96 overflow-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="sticky top-0 bg-white">
                      <th className="px-3 py-2 text-left font-medium text-ink border-b border-rule">
                        School Year
                      </th>
                      <th className="px-3 py-2 text-left font-medium text-ink border-b border-rule">
                        Grade
                      </th>
                      <th className="px-3 py-2 text-left font-medium text-ink border-b border-rule">
                        Race/Ethnicity
                      </th>
                      <th className="px-3 py-2 text-left font-medium text-ink border-b border-rule">
                        Sex
                      </th>
                      <th className="px-3 py-2 text-right font-medium text-ink border-b border-rule">
                        Student Count
                      </th>
                      {entityType === 'district' && (
                        <th className="px-3 py-2 text-left font-medium text-ink border-b border-rule">
                          School Code
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {membershipData.slice(0, 100).map((row, index) => (
                      <tr key={index} className="border-b border-hairline">
                        <td className="px-3 py-2 text-ink">{row.school_year}</td>
                        <td className="px-3 py-2 text-ink">{row.grade}</td>
                        <td className="px-3 py-2 text-ink">{row.race_ethnicity}</td>
                        <td className="px-3 py-2 text-ink">{row.sex}</td>
                        <td className="px-3 py-2 text-right text-ink">
                          {(row.student_count || row.total_student_count || 0).toLocaleString()}
                        </td>
                        {entityType === 'district' && (
                          <td className="px-3 py-2 text-ink">{row.ncessch}</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </CopyableWrapper>
          {membershipData.length > 100 && (
            <p className="mt-4 text-sm italic text-muted">
              Showing first 100 rows of {membershipData.length} total records
            </p>
          )}
        </div>
      ) : (
        <p className="text-muted">No membership data available</p>
      )}
    </div>
  );

  const renderHistoricalEnrollment = () => {
    return (
      <div>
        <SectionHeading id="historical-enrollment">Historical Enrollment</SectionHeading>
        {historicalEnrollmentData.isLoading ? (
          <div className="border border-rule bg-white p-6">
            <div className="flex items-center justify-center h-64 text-subtle">
              <div className="animate-pulse">Loading historical enrollment data...</div>
            </div>
          </div>
        ) : historicalEnrollmentData.error ? (
          <Callout.Root color="red">
            <Callout.Text>
              Failed to load historical enrollment data: {historicalEnrollmentData.error}
            </Callout.Text>
          </Callout.Root>
        ) : (
          <div>
            <HistoricalEnrollmentChart
              historicalData={historicalEnrollmentData}
              currentYear={year}
            />
          </div>
        )}
      </div>
    );
  };

  const hasLocation = directoryInfo?.bounds != null;
  const showMap = directoryLoading || hasLocation;

  return (
    <div className="min-h-screen bg-white w-full">
      <header className="relative border-b border-rule z-10">
        {showMap && (
          <div className="h-56 w-full border-b border-rule bg-wash md:absolute md:inset-0 md:h-auto md:border-b-0">
            {directoryInfo?.bounds && (
              <React.Suspense fallback={null}>
                <SchoolMap
                  ncesCode={ncesCode}
                  bounds={directoryInfo.bounds}
                  insetRef={summaryCardRef}
                  columnRef={summaryColumnRef}
                />
              </React.Suspense>
            )}
          </div>
        )}
        <div
          ref={summaryColumnRef}
          className={`relative max-w-5xl mx-auto px-6 py-4 ${showMap ? 'md:py-12 pointer-events-none' : ''}`}
        >
          <div
            ref={summaryCardRef}
            className={
              showMap
                ? 'pointer-events-auto md:max-w-xl md:border md:border-rule md:bg-white md:p-6'
                : ''
            }
          >
            <h1 className="text-4xl font-display font-medium text-ink flex items-center gap-3 mb-2 group">
              {directoryLoading ? (
                <span className="text-subtle">Loading...</span>
              ) : directoryInfo?.sch_name ? (
                <a
                  href="#"
                  className="hover:text-muted inline-flex items-center gap-2"
                  onClick={e => {
                    e.preventDefault();
                    copyLinkToClipboard('');
                  }}
                >
                  {directoryInfo.sch_name}
                  <Link1Icon
                    className={`w-5 h-5 opacity-0 group-hover:opacity-100 transition-opacity ${copiedLink === '' ? 'text-blue' : 'text-muted'}`}
                  />
                </a>
              ) : (
                `${entityType === 'district' ? 'District' : 'School'} Profile`
              )}
            </h1>
            {directoryInfo?.street_address && (
              <p className="text-muted mb-2">
                {directoryInfo.street_address}, {directoryInfo.city}, {directoryInfo.state_code}{' '}
                {directoryInfo.zip_code}
                {directoryInfo.county_name && ` · ${directoryInfo.county_name}`}
              </p>
            )}
            <div
              className={`grid text-sm text-muted ${showMap ? 'sm:grid-cols-2' : 'lg:grid-cols-3 md:grid-cols-2 sm:grid-cols-1'}`}
            >
              <span className="flex items-center gap-2">
                NCES ID: {ncesCode}
                <a
                  href={`https://nces.ed.gov/ccd/schoolsearch/school_detail.asp?Search=1&ID=${ncesCode}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue hover:text-ink inline-flex items-center gap-1"
                  title="View on NCES School Search"
                >
                  <ExternalLinkIcon className="w-3 h-3" />
                </a>
              </span>
              <span>School Year: {year}</span>
              {summary && 'schoolCount' in summary && (
                <span>Number of Schools: {summary.schoolCount.toLocaleString()}</span>
              )}
              {entityType === 'school' && (
                <span>
                  District:{' '}
                  <Link asChild>
                    <RouterLink to={`/profiles/${ncesCode.slice(0, 7)}`}>
                      {directoryInfo?.lea_name || ncesCode.slice(0, 7)}
                    </RouterLink>
                  </Link>
                </span>
              )}
              {/* Directory Stats Grid */}
              {directoryInfo?.sch_type && (
                <span>School Type: {directoryInfo.sch_type || 'N/A'}</span>
              )}
              {directoryInfo?.sch_level && (
                <span>School Level: {directoryInfo.sch_level || 'N/A'}</span>
              )}
              {directoryInfo?.charter && (
                <span>Charter School: {directoryInfo.charter || 'N/A'}</span>
              )}
              {directoryInfo?.sy_status && <span>Status: {directoryInfo.sy_status || 'N/A'}</span>}
            </div>

            {/* Grade Band Visualization */}
            {entityType === 'school' && directoryInfo && (
              <div className="mt-4">
                <GradeBand directoryInfo={directoryInfo} />
              </div>
            )}

            {/* Navigation */}
            <nav className="mt-4 flex flex-wrap gap-x-6 gap-y-1">
              <Link href="#demographics" size="2">
                &rarr; Demographics
              </Link>
              <Link href="#lunch" size="2">
                &rarr; Lunch Eligibility
              </Link>
              <Link href="#data" size="2">
                &rarr; Raw Data
              </Link>
              <Link href="#historical-enrollment" size="2">
                &rarr; Historical Enrollment
              </Link>
            </nav>
          </div>
        </div>
      </header>

      {/* Year Fallback Notification */}
      {fallbackToDefault && urlYear && urlYear !== DEFAULT_SCHOOL_YEAR && (
        <div className="max-w-5xl mx-auto px-6 mt-4">
          <Callout.Root color="amber" variant="outline">
            <Callout.Text>
              <span className="font-medium">Note:</span> Data for school year {urlYear} is not
              available. Showing data for {DEFAULT_SCHOOL_YEAR} instead.
              {availableYears && availableYears.length > 0 && (
                <span> Available years: {availableYears.join(', ')}.</span>
              )}
            </Callout.Text>
          </Callout.Root>
        </div>
      )}

      {/* Placeholder content */}
      <main className="max-w-5xl mx-auto px-6 py-8">
        {!isSystemReady || dataLoading || directoryLoading ? (
          <div className="space-y-12">
            <section id="overview">
              <div>
                <Heading as="h4" size="3" weight="medium" className="mb-4">
                  Total enrollment
                </Heading>
                <span className="text-subtle">Loading...</span>
              </div>
            </section>
            <section id="demographics">
              <div>
                <SectionHeading id="demographics">Demographics</SectionHeading>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  <div className="border border-rule bg-white p-6">
                    <Heading as="h4" size="3" weight="medium" className="mb-4">
                      By Gender
                    </Heading>
                    <div className="flex flex-col items-center justify-center h-[280px] text-subtle">
                      <div className="animate-pulse">Loading chart...</div>
                    </div>
                  </div>
                  <div className="lg:col-span-2 border border-rule bg-white p-6">
                    <Heading as="h4" size="3" weight="medium" className="mb-4">
                      By Race/Ethnicity
                    </Heading>
                    <div className="flex items-center justify-center h-[300px] text-subtle">
                      <div className="animate-pulse">Loading chart...</div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
            <section id="data">
              <div>
                <SectionHeading id="data">Raw Membership Data</SectionHeading>
                <div className="border border-rule bg-white p-6">
                  <div className="flex items-center justify-center h-32 text-subtle">
                    <div className="animate-pulse">Loading data...</div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        ) : (dataError && !yearNotAvailable) || directoryError ? (
          <Callout.Root color="red">
            <Callout.Text weight="bold">Error Loading Data</Callout.Text>
            {dataError && <Callout.Text>{dataError}</Callout.Text>}
            {directoryError && <Callout.Text>Directory error: {directoryError}</Callout.Text>}
          </Callout.Root>
        ) : (
          <div className="space-y-12">
            <section id="overview">{renderOverview()}</section>
            <section id="demographics">{renderDemographics()}</section>
            <section id="lunch">{renderLunch()}</section>
            <section id="data">{renderRawData()}</section>
            <section id="historical-enrollment">{renderHistoricalEnrollment()}</section>
          </div>
        )}
      </main>
    </div>
  );
}
