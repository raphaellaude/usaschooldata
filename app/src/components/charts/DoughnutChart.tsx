import {Group} from '@visx/group';
import {Pie} from '@visx/shape';
import {ParentSize} from '@visx/responsive';

import {Legend} from '../../design-system';
import {CATEGORICAL, FONT_FAMILY, INK, labelFill} from '../../design-system/charts';

interface DoughnutData {
  label: string;
  value: number;
}

interface DoughnutChartProps {
  data: DoughnutData[];
  width?: number;
  height?: number;
  colorMapping?: {[key: string]: string};
}

const DoughnutChartInner = ({
  data,
  width = 300,
  height = 300,
  colorMapping,
}: DoughnutChartProps) => {
  const margin = {top: 20, right: 20, bottom: 20, left: 20};
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const radius = Math.min(innerWidth, innerHeight) / 2;
  const centerY = innerHeight / 2;
  const centerX = innerWidth / 2;
  const donutThickness = 50;

  // Filter out zero values
  const filteredData = data.filter(d => d.value > 0);

  if (filteredData.length === 0) {
    return (
      <div
        style={{
          width,
          height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <p className="text-muted">No data available</p>
      </div>
    );
  }

  // Color function - use colorMapping if provided, otherwise cycle through default colors
  const getColor = (label: string, index: number) => {
    if (colorMapping && colorMapping[label]) {
      return colorMapping[label];
    }
    return CATEGORICAL[index % CATEGORICAL.length];
  };

  const total = filteredData.reduce((sum, d) => sum + d.value, 0);

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 flex items-center justify-center">
        <svg width={width} height={height}>
          <Group top={centerY + margin.top} left={centerX + margin.left}>
            <Pie
              data={filteredData}
              pieValue={d => d.value}
              outerRadius={radius}
              innerRadius={radius - donutThickness}
            >
              {pie => {
                return pie.arcs.map((arc, index) => {
                  const {label, value} = arc.data;
                  const [centroidX, centroidY] = pie.path.centroid(arc);
                  const hasSpaceForLabel = arc.endAngle - arc.startAngle >= 0.1;
                  const arcPath = pie.path(arc) || '';
                  const percentage = ((value / total) * 100).toFixed(1);
                  const color = getColor(label, index);

                  return (
                    <g key={`arc-${label}`}>
                      <path d={arcPath} fill={color} stroke={INK} strokeWidth={1} />
                      {hasSpaceForLabel && (
                        <text
                          x={centroidX}
                          y={centroidY}
                          dy=".33em"
                          fontSize={12}
                          fontWeight={500}
                          fontFamily={FONT_FAMILY}
                          fill={labelFill(color)}
                          textAnchor="middle"
                          pointerEvents="none"
                        >
                          {percentage}%
                        </text>
                      )}
                    </g>
                  );
                });
              }}
            </Pie>
            {/* Center total */}
            <text
              x={0}
              y={0}
              dy=".33em"
              fontSize={20}
              fontWeight={500}
              fontFamily="'Jost Variable', sans-serif"
              fill={INK}
              textAnchor="middle"
              pointerEvents="none"
            >
              {total.toLocaleString()}
            </text>
            <text
              x={0}
              y={20}
              dy=".33em"
              fontSize={12}
              fontFamily={FONT_FAMILY}
              textAnchor="middle"
              pointerEvents="none"
              fill={INK}
            >
              Total
            </text>
          </Group>
        </svg>
      </div>

      {/* Legend - now part of normal flow */}
      <div className="mt-4">
        <Legend
          items={filteredData.map(({label}, index) => ({label, color: getColor(label, index)}))}
        />
      </div>
    </div>
  );
};

export default function DoughnutChart({data, width, height, colorMapping}: DoughnutChartProps) {
  if (width && height) {
    return (
      <DoughnutChartInner data={data} width={width} height={height} colorMapping={colorMapping} />
    );
  }

  return (
    <ParentSize>
      {({width, height}) => (
        <DoughnutChartInner
          data={data}
          width={Math.min(width, 400)}
          height={Math.min(height, 300)}
          colorMapping={colorMapping}
        />
      )}
    </ParentSize>
  );
}
