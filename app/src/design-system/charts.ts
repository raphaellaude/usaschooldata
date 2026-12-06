export const INK = '#141414';
export const RED = '#d42a1f';
export const BLUE = '#1f4e9e';
export const YELLOW = '#f3c316';
export const SKY = '#8fb0dc';
export const ROSE = '#ec9a8f';
export const CREAM = '#f7e3a1';
export const STONE = '#8c877d';
export const PEBBLE = '#d6d1c6';

export const SERIES_COLOR = BLUE;

export const RACE_ETHNICITY_COLORS: Record<string, string> = {
  'American Indian or Alaska Native': INK,
  Asian: SKY,
  'Asian or Pacific Islander': '#5d82bf',
  'Black or African American': YELLOW,
  'Hispanic/Latino': RED,
  'Native Hawaiian or Other Pacific Islander': ROSE,
  'Two or more races': STONE,
  White: BLUE,
  'Not reported': PEBBLE,
};

export const SEX_COLORS: Record<string, string> = {
  Male: BLUE,
  Female: YELLOW,
  'Not reported': PEBBLE,
};

export const FRL_COLORS: Record<string, string> = {
  'Free lunch': RED,
  'Reduced-price lunch': ROSE,
  'Free or reduced-price, not split': YELLOW,
  'Other students': STONE,
  'Not reported': PEBBLE,
};

export const CATEGORICAL = [BLUE, YELLOW, RED, INK, SKY, ROSE, STONE];

export const MARK_STROKE = {stroke: INK, strokeWidth: 1, shapeRendering: 'crispEdges'} as const;

export const FONT_FAMILY = "'Inter Variable', system-ui, sans-serif";

export const AXIS_PROPS = {
  stroke: INK,
  tickStroke: INK,
  tickLength: 4,
} as const;

export const TICK_LABEL = {
  fontSize: 12,
  fill: INK,
  fontFamily: FONT_FAMILY,
} as const;

export const labelFill = (background: string) => {
  const hex = background.replace('#', '');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? INK : '#fff';
};
