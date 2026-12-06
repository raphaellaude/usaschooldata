export const DEFAULT_COLORS = [
  '#87789c', // American Indian or Alaska Native
  '#5eab46', // Asian
  '#ffd400', // Black or African American
  '#f181b3', // Hispanic/Latino
  '#f04e23', // Native Hawaiian or Other Pacific Islander
  '#6b4725', // Two or more races
  '#2b87c8', // White
];

export const SERIES_COLOR = '#404040';

export const STRIPES: Record<string, [string, string]> = {
  'stripes-api': ['#5eab46', '#f04e23'],
};

export const cssFill = (color: string) => {
  const stripes = STRIPES[color.match(/^url\(#(.+)\)$/)?.[1] ?? ''];
  return stripes
    ? `repeating-linear-gradient(135deg, ${stripes[0]} 0 3px, ${stripes[1]} 3px 6px)`
    : color;
};

export const RACE_ETHNICITY_COLORS: Record<string, string> = {
  'American Indian or Alaska Native': '#87789c',
  Asian: '#5eab46',
  'Asian or Pacific Islander': 'url(#stripes-api)',
  'Black or African American': '#ffd400',
  'Hispanic/Latino': '#f181b3',
  'Native Hawaiian or Other Pacific Islander': '#f04e23',
  'Two or more races': '#6b4725',
  White: '#2b87c8',
  'Not reported': '#9ca3af',
};

export const SEX_COLORS: Record<string, string> = {
  Male: DEFAULT_COLORS[0],
  Female: DEFAULT_COLORS[1],
  'Not reported': RACE_ETHNICITY_COLORS['Not reported'],
};

export const FRL_COLORS: Record<string, string> = {
  'Free lunch': '#f35eb7',
  'Reduced-price lunch': '#f78fcc',
  'Free or reduced-price, not split': '#fab7df',
  'Other students': '#6b7280',
  'Not reported': '#9ca3af',
};
