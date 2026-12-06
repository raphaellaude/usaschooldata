import {useState, useMemo} from 'react';
import {Group} from '@visx/group';
import {Bar, BarStack} from '@visx/shape';
import {scaleLinear, scaleBand, scaleOrdinal} from '@visx/scale';
import {AxisBottom, AxisLeft} from '@visx/axis';
import {ParentSize} from '@visx/responsive';
import CopyableWrapper from '../CopyableWrapper';
import Loading from '../Loading';
import type {BreakdownType, HistoricalEnrollmentData} from '../../hooks/useHistoricalEnrollment';
import {Checkbox, Legend, SegmentedControl, Select, Slider, Text} from '../../design-system';
import {
  FRL_COLORS,
  RACE_ETHNICITY_COLORS,
  SERIES_COLOR,
  STRIPES,
  SEX_COLORS,
} from '../../design-system/charts';

interface HistoricalEnrollmentChartProps {
  historicalData: HistoricalEnrollmentData;
  currentYear?: string;
  width?: number;
  height?: number;
}

// Define the canonical order for race/ethnicity categories (matching Profile.tsx)
const RACE_ETHNICITY_ORDER = [
  'American Indian or Alaska Native',
  'Asian',
  'Asian or Pacific Islander',
  'Black or African American',
  'Hispanic/Latino',
  'Native Hawaiian or Other Pacific Islander',
  'Two or more races',
  'White',
  'Not reported',
];

interface StackedDataPoint {
  year: string;
  [key: string]: string | number;
}

interface SimpleBarData {
  year: string;
  total: number;
}

const HistoricalEnrollmentChartInner = ({
  historicalData: allHistoricalData,
  currentYear,
  width = 800,
  height = 500,
}: HistoricalEnrollmentChartProps) => {
  const [breakdownType, setBreakdownType] = useState<BreakdownType>('none');
  const [isPercentStacked, setIsPercentStacked] = useState(false);

  const historicalData = useMemo(() => {
    const range = allHistoricalData.yearRange;
    const inRange = (d: {school_year: string}) =>
      !range || (d.school_year >= range[0] && d.school_year <= range[1]);
    return {
      ...allHistoricalData,
      byYear: allHistoricalData.byYear.filter(inRange),
      byRaceEthnicity: allHistoricalData.byRaceEthnicity.filter(inRange),
      bySex: allHistoricalData.bySex.filter(inRange),
      frlByYear: allHistoricalData.frlByYear.filter(inRange),
    };
  }, [allHistoricalData]);

  const margin = {top: 20, right: 0, bottom: 80, left: 64};
  const innerWidth = width - margin.left - margin.right;

  // Transform data based on current breakdown type
  const {chartData, demographicKeys, colorScale} = useMemo<{
    chartData: SimpleBarData[] | StackedDataPoint[];
    demographicKeys: string[];
    colorScale: any;
  }>(() => {
    if (breakdownType === 'none') {
      // Simple bar chart data
      const data: SimpleBarData[] = historicalData.byYear.map(d => ({
        year: d.school_year,
        total: d.total_enrollment,
      }));
      return {
        chartData: data,
        demographicKeys: [],
        colorScale: scaleOrdinal<string, string>({
          domain: [],
          range: [],
        }),
      };
    }

    let data: StackedDataPoint[];
    let keys: string[];
    let colors: Record<string, string>;
    if (breakdownType === 'race_ethnicity') {
      data = historicalData.byRaceEthnicity.map(d => ({
        year: d.school_year,
        'American Indian or Alaska Native': d.native_american,
        Asian: d.asian,
        'Asian or Pacific Islander': d.asian_pacific_islander,
        'Black or African American': d.black,
        'Hispanic/Latino': d.hispanic,
        'Native Hawaiian or Other Pacific Islander': d.pacific_islander,
        'Two or more races': d.multiracial,
        White: d.white,
        'Not reported': d.not_reported,
      }));
      keys = RACE_ETHNICITY_ORDER;
      colors = RACE_ETHNICITY_COLORS;
    } else if (breakdownType === 'sex') {
      data = historicalData.bySex.map(d => ({
        year: d.school_year,
        Male: d.male,
        Female: d.female,
        'Not reported': d.not_reported,
      }));
      keys = ['Male', 'Female', 'Not reported'];
      colors = SEX_COLORS;
    } else {
      const frlByYear = new Map(historicalData.frlByYear.map(d => [d.school_year, d]));
      keys = Object.keys(FRL_COLORS);
      colors = FRL_COLORS;
      data = historicalData.byYear.map(d => {
        const frl = frlByYear.get(d.school_year);
        const row: StackedDataPoint = {year: d.school_year};
        keys.forEach(key => (row[key] = 0));
        if (frl?.eligible == null) {
          row['Not reported'] = d.total_enrollment;
        } else {
          row['Free lunch'] = frl.free_lunch ?? 0;
          row['Reduced-price lunch'] = frl.reduced_price_lunch ?? 0;
          row['Free or reduced-price, not split'] = frl.free_or_reduced_not_split ?? 0;
          row['Other students'] = Math.max(0, d.total_enrollment - frl.eligible);
        }
        return row;
      });
    }

    // Only include categories that have data
    keys = keys.filter(cat => data.some(d => (d[cat] as number) > 0));

    if (isPercentStacked) {
      data.forEach(d => {
        const total = keys.reduce((sum, key) => sum + ((d[key] as number) || 0), 0);
        if (total > 0) {
          keys.forEach(key => {
            const value = d[key] as number | undefined;
            d[key] = ((value || 0) / total) * 100;
          });
        }
      });
    }

    return {
      chartData: data,
      demographicKeys: keys,
      colorScale: scaleOrdinal<string, string>({
        domain: keys,
        range: keys.map(k => colors[k] || SERIES_COLOR),
      }),
    };
  }, [historicalData, breakdownType, isPercentStacked]);

  // Scales
  const xScale = scaleBand({
    domain: chartData.map(d => d.year),
    range: [0, innerWidth],
    padding: 0.2,
  });
  const narrowBars = xScale.step() < 48;
  const innerHeight = height - margin.top - margin.bottom;

  const maxEnrollment = useMemo(() => {
    const sum = (d: object) =>
      Object.values(d).reduce((acc, v) => acc + (typeof v === 'number' ? v : 0), 0);
    return Math.max(
      0,
      ...historicalData.byYear.map(d => d.total_enrollment || 0),
      ...historicalData.byRaceEthnicity.map(sum),
      ...historicalData.bySex.map(sum),
      ...historicalData.frlByYear.map(d => d.eligible ?? 0)
    );
  }, [historicalData]);
  const maxValue = isPercentStacked && breakdownType !== 'none' ? 100 : maxEnrollment;

  const yScale = scaleLinear({
    domain: [0, maxValue || 1],
    range: [innerHeight, 0],
    nice: true,
  });

  // Determine the data to export based on current view
  const exportData = useMemo(() => {
    if (breakdownType === 'none') {
      return historicalData.byYear;
    } else if (breakdownType === 'race_ethnicity') {
      return historicalData.byRaceEthnicity;
    } else if (breakdownType === 'sex') {
      return historicalData.bySex;
    } else {
      return historicalData.frlByYear;
    }
  }, [breakdownType, historicalData]);

  const exportFilename = useMemo(() => {
    if (breakdownType === 'none') {
      return 'historical-enrollment';
    } else if (breakdownType === 'race_ethnicity') {
      return 'historical-enrollment-by-race-ethnicity';
    } else if (breakdownType === 'sex') {
      return 'historical-enrollment-by-sex';
    } else {
      return 'historical-lunch-eligibility';
    }
  }, [breakdownType]);

  if (chartData.length === 0) {
    return (
      <div>
        <div className="mb-4 flex gap-2">
          <ControlButtons
            breakdownType={breakdownType}
            setBreakdownType={setBreakdownType}
            isPercentStacked={isPercentStacked}
            setIsPercentStacked={setIsPercentStacked}
            schoolYears={historicalData.schoolYears}
            yearRange={historicalData.yearRange}
            setYearRange={historicalData.setYearRange}
            isFetching={historicalData.isFetching}
          />
        </div>
        <div
          style={{
            width,
            height,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <p>No historical enrollment data available</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Control buttons */}
      <div className="mb-4 flex gap-2 flex-wrap items-center">
        <ControlButtons
          breakdownType={breakdownType}
          setBreakdownType={setBreakdownType}
          isPercentStacked={isPercentStacked}
          setIsPercentStacked={setIsPercentStacked}
          schoolYears={historicalData.schoolYears}
          yearRange={historicalData.yearRange}
          setYearRange={historicalData.setYearRange}
          isFetching={historicalData.isFetching}
        />
      </div>

      <CopyableWrapper
        data={exportData}
        filename={exportFilename}
        sql={historicalData.sql[breakdownType]}
      >
        <div className="pb-8">
          {/* Chart */}
          <div style={{minHeight: '500px'}}>
            <svg width={width} height={height}>
              <defs>
                {Object.entries(STRIPES).map(([id, [first, second]]) => (
                  <pattern
                    key={id}
                    id={id}
                    width={6}
                    height={6}
                    patternUnits="userSpaceOnUse"
                    patternTransform="rotate(-45)"
                  >
                    <rect width={6} height={3} fill={first} />
                    <rect y={3} width={6} height={3} fill={second} />
                  </pattern>
                ))}
              </defs>
              <Group top={margin.top} left={margin.left}>
                {breakdownType === 'none' ? (
                  // Simple bars for default view
                  (chartData as SimpleBarData[]).map(d => {
                    const barWidth = xScale.bandwidth();
                    const barHeight = Math.max(0, innerHeight - yScale(d.total || 0));
                    const barX = xScale(d.year) || 0;
                    const barY = yScale(d.total || 0);
                    const label = (d.total || 0).toLocaleString();
                    const labelY = narrowBars ? barY + 6 : barY - 5;
                    const showLabel =
                      d.total > 0 && (!narrowBars || barHeight > label.length * 8 + 12);

                    return (
                      <Group key={d.year}>
                        <Bar
                          x={barX}
                          y={barY}
                          width={barWidth}
                          height={barHeight}
                          fill={SERIES_COLOR}
                        />
                        {/* Value label */}
                        {showLabel && (
                          <text
                            x={barX + barWidth / 2}
                            y={labelY}
                            textAnchor={narrowBars ? 'end' : 'middle'}
                            dominantBaseline={narrowBars ? 'middle' : 'auto'}
                            transform={
                              narrowBars
                                ? `rotate(-90 ${barX + barWidth / 2} ${labelY})`
                                : undefined
                            }
                            fontSize={narrowBars ? 12 : 14}
                            fontWeight={d.year === currentYear ? 'bold' : 'normal'}
                            fill={narrowBars ? 'white' : '#333'}
                            pointerEvents="none"
                          >
                            {label}
                          </text>
                        )}
                      </Group>
                    );
                  })
                ) : (
                  // Stacked bars for breakdown views
                  <BarStack
                    data={chartData as StackedDataPoint[]}
                    keys={demographicKeys}
                    x={d => d.year}
                    xScale={xScale}
                    yScale={yScale}
                    color={colorScale}
                  >
                    {barStacks =>
                      barStacks.map(barStack =>
                        barStack.bars.map(bar => {
                          // Calculate total for this year to determine percentage
                          const yearData = chartData[bar.index] as StackedDataPoint;
                          const yearTotal = demographicKeys.reduce((sum, key) => {
                            const value = yearData[key];
                            return sum + (typeof value === 'number' ? value : 0);
                          }, 0);

                          // Get the value for this segment
                          const segmentValue =
                            typeof bar.bar[1] === 'number' && typeof bar.bar[0] === 'number'
                              ? bar.bar[1] - bar.bar[0]
                              : 0;

                          // Calculate percentage
                          const percentage = yearTotal > 0 ? (segmentValue / yearTotal) * 100 : 0;

                          // Only show label if >= 7%
                          const shouldShowLabel = percentage >= 7;
                          const label = isPercentStacked
                            ? `${segmentValue.toFixed(1)}%`
                            : segmentValue.toLocaleString();
                          const labelX = bar.x + bar.width / 2;
                          const labelY = bar.y + bar.height / 2;

                          return (
                            <Group key={`bar-stack-${barStack.index}-${bar.index}`}>
                              <rect
                                x={bar.x}
                                y={bar.y}
                                height={bar.height}
                                width={bar.width}
                                fill={bar.color}
                              />
                              {shouldShowLabel &&
                                bar.height > (narrowBars ? label.length * 7 + 4 : 15) && (
                                  <text
                                    x={labelX}
                                    y={labelY}
                                    textAnchor="middle"
                                    dominantBaseline="middle"
                                    transform={
                                      narrowBars ? `rotate(-90 ${labelX} ${labelY})` : undefined
                                    }
                                    fontSize={12}
                                    fill="white"
                                    pointerEvents="none"
                                  >
                                    {label}
                                  </text>
                                )}
                            </Group>
                          );
                        })
                      )
                    }
                  </BarStack>
                )}

                {/* Y Axis */}
                <AxisLeft
                  scale={yScale}
                  stroke="#333"
                  tickStroke="#333"
                  tickLabelProps={{
                    fontSize: 14,
                    textAnchor: 'end',
                    dy: '0.33em',
                    dx: '-0.25em',
                    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
                  }}
                  tickFormat={value => {
                    if (isPercentStacked) {
                      return `${value}%`;
                    }
                    return Number(value).toLocaleString(undefined, {
                      notation: yScale.domain()[1] >= 100000 ? 'compact' : 'standard',
                    });
                  }}
                />

                {/* X Axis */}
                <AxisBottom
                  top={innerHeight}
                  scale={xScale}
                  stroke="#333"
                  tickStroke="transparent"
                  tickLabelProps={tickValue => ({
                    fontSize: 14,
                    textAnchor: 'middle',
                    dy: '0.33em',
                    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
                    // Bold the current year
                    fontWeight: tickValue === currentYear ? 'bold' : 'normal',
                  })}
                  tickFormat={value => {
                    // Show shortened year format (e.g., "2023-2024" -> "23-24")
                    const parts = (value as string).split('-');
                    if (parts.length === 2) {
                      if (narrowBars) {
                        return parts[0].slice(2);
                      }
                      return `${parts[0].slice(2)}-${parts[1].slice(2)}`;
                    }
                    return value as string;
                  }}
                />
              </Group>
            </svg>
          </div>

          {/* Legend (only show for breakdown views) */}
          {breakdownType !== 'none' && demographicKeys.length > 0 && (
            <div className="mt-4">
              <Legend items={demographicKeys.map(key => ({label: key, color: colorScale(key)}))} />
            </div>
          )}
        </div>
      </CopyableWrapper>
    </div>
  );
};

const BREAKDOWNS: {value: BreakdownType; label: string}[] = [
  {value: 'none', label: 'Total'},
  {value: 'race_ethnicity', label: 'By Race/Ethnicity'},
  {value: 'sex', label: 'By Gender'},
  {value: 'frl', label: 'By Lunch Eligibility'},
];

// Control buttons component
interface ControlButtonsProps {
  breakdownType: BreakdownType;
  setBreakdownType: (type: BreakdownType) => void;
  isPercentStacked: boolean;
  setIsPercentStacked: (value: boolean) => void;
  schoolYears: string[];
  yearRange: [string, string] | null;
  setYearRange: (range: [string, string]) => void;
  isFetching: boolean;
}

const ControlButtons = ({
  breakdownType,
  setBreakdownType,
  isPercentStacked,
  setIsPercentStacked,
  schoolYears,
  yearRange,
  setYearRange,
  isFetching,
}: ControlButtonsProps) => {
  return (
    <>
      <SegmentedControl.Root
        className="hidden sm:inline-grid"
        value={breakdownType}
        onValueChange={value => setBreakdownType(value as BreakdownType)}
      >
        {BREAKDOWNS.map(({value, label}) => (
          <SegmentedControl.Item key={value} value={value}>
            {label}
          </SegmentedControl.Item>
        ))}
      </SegmentedControl.Root>
      <Select.Root
        value={breakdownType}
        onValueChange={value => setBreakdownType(value as BreakdownType)}
      >
        <Select.Trigger className="sm:hidden" />
        <Select.Content position="popper">
          {BREAKDOWNS.map(({value, label}) => (
            <Select.Item key={value} value={value}>
              {label}
            </Select.Item>
          ))}
        </Select.Content>
      </Select.Root>

      <Text
        as="label"
        size="2"
        className={`flex items-center gap-2 sm:ml-4 ${breakdownType === 'none' ? 'invisible' : ''}`}
      >
        <Checkbox
          checked={isPercentStacked}
          onCheckedChange={checked => setIsPercentStacked(checked === true)}
        />
        Show as 100% stacked
      </Text>

      {yearRange && schoolYears.length > 1 && (
        <YearRangeSlider
          schoolYears={schoolYears}
          yearRange={yearRange}
          setYearRange={setYearRange}
          isFetching={isFetching}
        />
      )}
    </>
  );
};

const shortYear = (year: string) => `${year.slice(0, 4)}-${year.slice(-2)}`;

const YearRangeSlider = ({
  schoolYears,
  yearRange,
  setYearRange,
  isFetching,
}: {
  schoolYears: string[];
  yearRange: [string, string];
  setYearRange: (range: [string, string]) => void;
  isFetching: boolean;
}) => {
  const lo = Math.max(0, schoolYears.indexOf(yearRange[0]));
  const hi = Math.max(lo, schoolYears.indexOf(yearRange[1]));

  return (
    <div className="flex w-full items-center gap-3 whitespace-nowrap text-sm text-ink sm:ml-auto sm:w-auto">
      <Loading className={isFetching ? '' : 'invisible'} />
      <span className="tabular-nums">{shortYear(schoolYears[lo])}</span>
      <Slider
        size="1"
        className="min-w-0 flex-1 sm:w-56 sm:flex-none"
        min={0}
        max={schoolYears.length - 1}
        step={1}
        minStepsBetweenThumbs={0}
        value={[lo, hi]}
        onValueChange={([a, b]) => setYearRange([schoolYears[a], schoolYears[b]])}
        aria-label="School year range"
      />
      <span className="tabular-nums">{shortYear(schoolYears[hi])}</span>
    </div>
  );
};

// Wrapper component with responsive sizing
export default function HistoricalEnrollmentChart({
  historicalData,
  currentYear,
  width,
  height,
}: HistoricalEnrollmentChartProps) {
  if (width && height) {
    return (
      <HistoricalEnrollmentChartInner
        historicalData={historicalData}
        currentYear={currentYear}
        width={width}
        height={height}
      />
    );
  }

  return (
    <ParentSize>
      {({width, height}) => (
        <HistoricalEnrollmentChartInner
          historicalData={historicalData}
          currentYear={currentYear}
          width={Math.min(width, 1000)}
          height={Math.min(height, 500)}
        />
      )}
    </ParentSize>
  );
}
