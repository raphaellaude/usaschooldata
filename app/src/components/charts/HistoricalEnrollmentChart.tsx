import {useState, useMemo} from 'react';
import {Group} from '@visx/group';
import {Bar, BarStack} from '@visx/shape';
import {scaleLinear, scaleBand, scaleOrdinal} from '@visx/scale';
import {AxisBottom, AxisLeft} from '@visx/axis';
import {LegendOrdinal} from '@visx/legend';
import {ParentSize} from '@visx/responsive';
import CopyableWrapper from '../CopyableWrapper';
import Loading from '../Loading';
import type {BreakdownType, HistoricalEnrollmentData} from '../../hooks/useHistoricalEnrollment';
import {FRL_COLORS} from '../../constants';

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

// Default color palette (based on historical race/ethnicity colors)
const DEFAULT_COLORS = [
  '#87789c', // American Indian or Alaska Native
  '#5eab46', // Asian
  '#ffd400', // Black or African American
  '#f181b3', // Hispanic/Latino
  '#f04e23', // Native Hawaiian or Other Pacific Islander
  '#6b4725', // Two or more races
  '#2b87c8', // White
];

// Color palettes for different demographics
const RACE_ETHNICITY_COLORS: Record<string, string> = {
  'American Indian or Alaska Native': '#87789c',
  Asian: '#5eab46',
  'Asian or Pacific Islander': '#9bcf3c',
  'Black or African American': '#ffd400',
  'Hispanic/Latino': '#f181b3',
  'Native Hawaiian or Other Pacific Islander': '#f04e23',
  'Two or more races': '#6b4725',
  White: '#2b87c8',
  'Not reported': '#9ca3af',
};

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
      colors = {
        Male: DEFAULT_COLORS[0],
        Female: DEFAULT_COLORS[1],
        'Not reported': RACE_ETHNICITY_COLORS['Not reported'],
      };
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
        range: keys.map(k => colors[k] || DEFAULT_COLORS[0]),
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
                          fill={DEFAULT_COLORS[0]}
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
            <div className="mt-4 flex justify-center">
              <LegendOrdinal scale={colorScale} direction="row" labelMargin="0 20px 0 0">
                {labels => (
                  <div className="flex flex-wrap gap-4 text-sm">
                    {labels.map((label, i) => (
                      <div key={`legend-${i}`} className="flex items-center gap-2">
                        <div
                          style={{
                            width: 16,
                            height: 16,
                            backgroundColor: label.value,
                            borderRadius: 2,
                          }}
                        />
                        <span>{label.text}</span>
                      </div>
                    ))}
                  </div>
                )}
              </LegendOrdinal>
            </div>
          )}
        </div>
      </CopyableWrapper>
    </div>
  );
};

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
  const buttonClass = (isActive: boolean) =>
    `px-3 py-1.5 text-sm rounded border transition-colors ${
      isActive
        ? 'bg-gray-800 text-white border-gray-800'
        : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
    }`;

  return (
    <>
      <div className="flex gap-2">
        <button
          className={buttonClass(breakdownType === 'none')}
          onClick={() => setBreakdownType('none')}
        >
          Total
        </button>
        <button
          className={buttonClass(breakdownType === 'race_ethnicity')}
          onClick={() => setBreakdownType('race_ethnicity')}
        >
          By Race/Ethnicity
        </button>
        <button
          className={buttonClass(breakdownType === 'sex')}
          onClick={() => setBreakdownType('sex')}
        >
          By Gender
        </button>
        <button
          className={buttonClass(breakdownType === 'frl')}
          onClick={() => setBreakdownType('frl')}
        >
          By Lunch Eligibility
        </button>
      </div>

      <div
        className={`flex items-center gap-2 ml-4 ${breakdownType === 'none' ? 'invisible' : ''}`}
      >
        <input
          type="checkbox"
          id="percent-stacked"
          checked={isPercentStacked}
          onChange={e => setIsPercentStacked(e.target.checked)}
          className="w-4 h-4 rounded border-gray-300 text-gray-800 focus:ring-gray-500"
        />
        <label htmlFor="percent-stacked" className="text-sm text-gray-700 cursor-pointer">
          Show as 100% stacked
        </label>
      </div>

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

const RANGE_INPUT_CLASS =
  'pointer-events-none absolute inset-0 h-4 w-full appearance-none bg-transparent ' +
  '[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 ' +
  '[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:cursor-pointer ' +
  '[&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-gray-800 ' +
  '[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 ' +
  '[&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-full ' +
  '[&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-gray-800';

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
  const last = schoolYears.length - 1;
  const lo = Math.max(0, schoolYears.indexOf(yearRange[0]));
  const hi = Math.max(lo, schoolYears.indexOf(yearRange[1]));
  const pct = (i: number) => (i / last) * 100;

  return (
    <div className="flex items-center gap-3 text-sm text-gray-700 ml-auto">
      <Loading className={isFetching ? '' : 'invisible'} />
      <span className="tabular-nums">{shortYear(schoolYears[lo])}</span>
      <div className="relative h-4 w-56">
        <div className="absolute inset-x-2 top-1/2 h-1 -translate-y-1/2 rounded bg-gray-200">
          <div
            className="absolute h-full rounded bg-gray-800"
            style={{left: `${pct(lo)}%`, right: `${100 - pct(hi)}%`}}
          />
        </div>
        <input
          type="range"
          aria-label="First school year"
          min={0}
          max={last}
          value={lo}
          onChange={e =>
            setYearRange([schoolYears[Math.min(+e.target.value, hi)], schoolYears[hi]])
          }
          className={RANGE_INPUT_CLASS}
          style={{zIndex: lo === last ? 2 : 1}}
        />
        <input
          type="range"
          aria-label="Last school year"
          min={0}
          max={last}
          value={hi}
          onChange={e =>
            setYearRange([schoolYears[lo], schoolYears[Math.max(+e.target.value, lo)]])
          }
          className={RANGE_INPUT_CLASS}
          style={{zIndex: 1}}
        />
      </div>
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
