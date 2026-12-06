import React, {useState, useEffect, useMemo, useRef} from 'react';
import {Link as RouterLink, useSearchParams} from 'react-router-dom';
import {Button, Callout, Link, Select, Spinner, Table, Text, TextField} from '../design-system';
import {useSchoolSearch} from '../hooks/useSchoolSearch';
import type {SearchFilters, SchoolSearchResult} from '../hooks/useSchoolSearch';
import {useDuckDB} from '../hooks/useDuckDB';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';

const SCHOOL_TYPES = [
  {value: 1, label: 'Regular School'},
  {value: 2, label: 'Special Education School'},
  {value: 3, label: 'Career and Technical School'},
  {value: 4, label: 'Alternative Education School'},
];

// NCES LEVEL field values (normalized in data pipeline)
const SCHOOL_LEVELS = [
  {value: 'Prekindergarten', label: 'Prekindergarten'},
  {value: 'Elementary', label: 'Elementary'},
  {value: 'Middle', label: 'Middle'},
  {value: 'High', label: 'High'},
  {value: 'Other', label: 'Other'},
];

const US_STATES = [
  {code: 'AL', name: 'Alabama'},
  {code: 'AK', name: 'Alaska'},
  {code: 'AZ', name: 'Arizona'},
  {code: 'AR', name: 'Arkansas'},
  {code: 'CA', name: 'California'},
  {code: 'CO', name: 'Colorado'},
  {code: 'CT', name: 'Connecticut'},
  {code: 'DE', name: 'Delaware'},
  {code: 'DC', name: 'District of Columbia'},
  {code: 'FL', name: 'Florida'},
  {code: 'GA', name: 'Georgia'},
  {code: 'HI', name: 'Hawaii'},
  {code: 'ID', name: 'Idaho'},
  {code: 'IL', name: 'Illinois'},
  {code: 'IN', name: 'Indiana'},
  {code: 'IA', name: 'Iowa'},
  {code: 'KS', name: 'Kansas'},
  {code: 'KY', name: 'Kentucky'},
  {code: 'LA', name: 'Louisiana'},
  {code: 'ME', name: 'Maine'},
  {code: 'MD', name: 'Maryland'},
  {code: 'MA', name: 'Massachusetts'},
  {code: 'MI', name: 'Michigan'},
  {code: 'MN', name: 'Minnesota'},
  {code: 'MS', name: 'Mississippi'},
  {code: 'MO', name: 'Missouri'},
  {code: 'MT', name: 'Montana'},
  {code: 'NE', name: 'Nebraska'},
  {code: 'NV', name: 'Nevada'},
  {code: 'NH', name: 'New Hampshire'},
  {code: 'NJ', name: 'New Jersey'},
  {code: 'NM', name: 'New Mexico'},
  {code: 'NY', name: 'New York'},
  {code: 'NC', name: 'North Carolina'},
  {code: 'ND', name: 'North Dakota'},
  {code: 'OH', name: 'Ohio'},
  {code: 'OK', name: 'Oklahoma'},
  {code: 'OR', name: 'Oregon'},
  {code: 'PA', name: 'Pennsylvania'},
  {code: 'RI', name: 'Rhode Island'},
  {code: 'SC', name: 'South Carolina'},
  {code: 'SD', name: 'South Dakota'},
  {code: 'TN', name: 'Tennessee'},
  {code: 'TX', name: 'Texas'},
  {code: 'UT', name: 'Utah'},
  {code: 'VT', name: 'Vermont'},
  {code: 'VA', name: 'Virginia'},
  {code: 'WA', name: 'Washington'},
  {code: 'WV', name: 'West Virginia'},
  {code: 'WI', name: 'Wisconsin'},
  {code: 'WY', name: 'Wyoming'},
];

const SchoolMap = React.lazy(() => import('./SchoolMap'));

const columnHelper = createColumnHelper<SchoolSearchResult>();

const ALL = 'all';

const FilterSelect = ({
  value,
  allLabel,
  options,
  onChange,
}: {
  value: string | number | undefined;
  allLabel: string;
  options: {value: string | number; label: string}[];
  onChange: (value: string | undefined) => void;
}) => (
  <Select.Root
    value={value === undefined ? ALL : String(value)}
    onValueChange={v => onChange(v === ALL ? undefined : v)}
  >
    <Select.Trigger />
    <Select.Content position="popper">
      <Select.Item value={ALL}>{allLabel}</Select.Item>
      {options.map(option => (
        <Select.Item key={option.value} value={String(option.value)}>
          {option.label}
        </Select.Item>
      ))}
    </Select.Content>
  </Select.Root>
);

const FilterChip = ({label, onRemove}: {label: string; onRemove: () => void}) => (
  <span className="inline-flex items-center gap-1 border border-rule bg-white px-2 py-0.5 text-sm text-ink">
    {label}
    <button
      onClick={onRemove}
      className="ml-1 cursor-pointer text-muted hover:text-link"
      aria-label={`Remove ${label} filter`}
    >
      ×
    </button>
  </span>
);

export default function Home() {
  const [searchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') || '';
  const [searchQuery, setSearchQuery] = useState(urlQuery);
  const [filters, setFilters] = useState<SearchFilters>({});
  const {isInitialized, isLoading: dbLoading, error: dbError} = useDuckDB();
  const {results, isSearching, error: searchError} = useSchoolSearch(searchQuery, filters, 50);
  const controlsRef = useRef<HTMLDivElement>(null);

  const hasActiveFilters =
    filters.kind ||
    filters.stateCode ||
    filters.schoolType ||
    filters.schoolLevel ||
    filters.charter;

  // Update searchQuery when URL param changes
  useEffect(() => {
    setSearchQuery(urlQuery);
  }, [urlQuery]);

  const columns = useMemo(
    () => [
      columnHelper.accessor('sch_name', {
        header: 'Name',
        cell: info => (
          <span className="flex items-center gap-2">
            {info.row.original.ncessch.length === 7 ? (
              <svg viewBox="0 0 64 64" className="h-4 w-4 shrink-0 fill-ink" aria-label="District">
                <title>District</title>
                <path
                  d="M4.6,17.2c-.4-1.4.4-2.8,1.8-3.3L21,8.6c.9-.3,1.9-.1,2.6.6l4.2,4.1c.8.8,2,1,3,.5l12.6-6.6c1-.5,2.3-.4,3.1.4l10.8,9.7c.9.8,1.1,2,.6,3l-4.3,9.1c-.4.8-.4,1.8.1,2.6l6.3,10.6c.7,1.2.4,2.7-.7,3.5L45,57.7c-.8.6-1.8.7-2.7.3l-11.6-5c-.7-.3-1.5-.3-2.2,0l-14.6,6.6c-1.6.7-3.4-.3-3.6-2l-2-15.2c-.1-.6-.3-1.1-.7-1.5L3.4,35.6c-.8-.9-.9-2.2-.3-3.2l2.7-4.4c.4-.6.5-1.4.3-2.1Z"
                  fill="none"
                  className="stroke-ink"
                  strokeWidth="8"
                  strokeLinejoin="round"
                  transform="translate(32 33) scale(.88) translate(-32 -33)"
                />
                <circle cx="25" cy="27" r="4.6" />
                <circle cx="40" cy="36" r="4.6" />
                <circle cx="25" cy="43" r="4.6" />
              </svg>
            ) : (
              <svg viewBox="0 0 64 64" className="h-4 w-4 shrink-0 fill-ink" aria-label="School">
                <title>School</title>
                <path d="M30.2,10.6V2.9c0-1.1,1.1-1.8,2.1-1.3l9.4,4.6c1,.5,1,1.9,0,2.4l-7.9,3.6Z" />
                <path d="M5.1,30.4L29.7,11c1.4-1.1,3.3-1.1,4.7,0l24.5,19.4c1.5,1.2.7,3.6-1.2,3.6H6.3c-1.9,0-2.7-2.4-1.2-3.6Z" />
                <path
                  fillRule="evenodd"
                  d="M10.6,38.2c0-1.1.9-2,2-2h38.8c1.1,0,2,.9,2,2v18.6c0,1.8-1.4,3.2-3.2,3.2H13.8c-1.8,0-3.2-1.4-3.2-3.2ZM27,60V49.2c0-2.8,2.2-5,5-5s5,2.2,5,5V60Z"
                />
              </svg>
            )}
            <Link asChild weight="medium">
              <RouterLink
                to={`/profiles/${info.row.original.ncessch}?year=${info.row.original.school_year}`}
              >
                {info.getValue()}
              </RouterLink>
            </Link>
          </span>
        ),
      }),
      columnHelper.accessor('lea_name', {
        header: 'District',
        cell: info =>
          info.getValue() ? (
            <Link asChild>
              <RouterLink to={`/profiles/${info.row.original.ncessch.slice(0, 7)}`}>
                {info.getValue()}
              </RouterLink>
            </Link>
          ) : (
            '—'
          ),
      }),
      columnHelper.accessor('state_code', {
        header: 'State',
        cell: info => info.getValue(),
      }),
      columnHelper.accessor('sch_level', {
        header: 'Level',
        cell: info => info.getValue() || '—',
      }),
      columnHelper.accessor('charter', {
        header: 'Charter',
        cell: info => info.getValue() || '—',
      }),
      columnHelper.accessor('ncessch', {
        header: 'NCES ID',
        cell: info => <span className="font-mono text-sm">{info.getValue()}</span>,
      }),
    ],
    []
  );

  const table = useReactTable({
    data: results,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="relative min-h-80 flex-grow bg-wash">
      <div className="absolute inset-0">
        <React.Suspense fallback={null}>
          <SchoolMap insetRef={controlsRef} />
        </React.Suspense>
      </div>
      <div className="pointer-events-none absolute inset-0 max-w-5xl mx-auto px-6 py-8">
        <div className="pointer-events-auto max-h-full overflow-auto border border-rule bg-white p-6 text-left">
          <div ref={controlsRef}>
            {dbLoading && <Text className="block text-muted">Setting things up...</Text>}
            {dbError && (
              <Callout.Root color="red">
                <Callout.Text>Error: {dbError}</Callout.Text>
              </Callout.Root>
            )}
            {isInitialized && (
              <>
                <TextField.Root
                  size="3"
                  placeholder="Search for schools or districts by name..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                >
                  {isSearching && (
                    <TextField.Slot side="right">
                      <Spinner />
                    </TextField.Slot>
                  )}
                </TextField.Root>

                <div className="mt-3 flex flex-wrap gap-3">
                  <FilterSelect
                    value={filters.kind}
                    allLabel="Schools & districts"
                    options={[
                      {value: 'school', label: 'Schools'},
                      {value: 'district', label: 'Districts'},
                    ]}
                    onChange={v =>
                      setFilters(prev => ({...prev, kind: v as SearchFilters['kind']}))
                    }
                  />
                  <FilterSelect
                    value={filters.stateCode}
                    allLabel="State"
                    options={US_STATES.map(state => ({value: state.code, label: state.name}))}
                    onChange={v => setFilters(prev => ({...prev, stateCode: v}))}
                  />
                  <FilterSelect
                    value={filters.schoolLevel}
                    allLabel="Level"
                    options={SCHOOL_LEVELS}
                    onChange={v => setFilters(prev => ({...prev, schoolLevel: v}))}
                  />
                  <FilterSelect
                    value={filters.schoolType}
                    allLabel="Type"
                    options={SCHOOL_TYPES}
                    onChange={v =>
                      setFilters(prev => ({...prev, schoolType: v ? Number(v) : undefined}))
                    }
                  />
                  <FilterSelect
                    value={filters.charter}
                    allLabel="All schools"
                    options={[
                      {value: 'No', label: 'Regular schools'},
                      {value: 'Yes', label: 'Charter schools'},
                    ]}
                    onChange={v => setFilters(prev => ({...prev, charter: v}))}
                  />
                </div>
              </>
            )}
          </div>
          {isInitialized && (
            <div>
              {hasActiveFilters && (
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  {filters.kind && (
                    <FilterChip
                      label={filters.kind === 'district' ? 'Districts' : 'Schools'}
                      onRemove={() => setFilters(prev => ({...prev, kind: undefined}))}
                    />
                  )}
                  {filters.stateCode && (
                    <FilterChip
                      label={
                        US_STATES.find(s => s.code === filters.stateCode)?.name || filters.stateCode
                      }
                      onRemove={() => setFilters(prev => ({...prev, stateCode: undefined}))}
                    />
                  )}
                  {filters.schoolLevel && (
                    <FilterChip
                      label={filters.schoolLevel}
                      onRemove={() => setFilters(prev => ({...prev, schoolLevel: undefined}))}
                    />
                  )}
                  {filters.schoolType && (
                    <FilterChip
                      label={
                        SCHOOL_TYPES.find(t => t.value === filters.schoolType)?.label || 'Unknown'
                      }
                      onRemove={() => setFilters(prev => ({...prev, schoolType: undefined}))}
                    />
                  )}
                  {filters.charter && (
                    <FilterChip
                      label={filters.charter === 'Yes' ? 'Charter' : 'Non-charter'}
                      onRemove={() => setFilters(prev => ({...prev, charter: undefined}))}
                    />
                  )}
                  <Button variant="ghost" size="1" onClick={() => setFilters({})} className="ml-2">
                    Clear all
                  </Button>
                  <Text size="2" className="ml-auto text-muted">
                    {results.length} results
                  </Text>
                </div>
              )}

              {results.length > 0 && !hasActiveFilters && (
                <Text as="div" size="2" className="mt-2 text-muted">
                  {results.length} results
                </Text>
              )}

              {searchError && (
                <Callout.Root color="red" className="mt-3">
                  <Callout.Text>Error: {searchError}</Callout.Text>
                </Callout.Root>
              )}

              {searchQuery.length > 0 && searchQuery.length < 3 && !hasActiveFilters && (
                <Text as="div" size="2" className="mt-3 text-muted">
                  Type at least 3 characters to search
                </Text>
              )}

              {results.length > 0 && (
                <Table.Root variant="surface" className="mt-3">
                  <Table.Header>
                    {table.getHeaderGroups().map(headerGroup => (
                      <Table.Row key={headerGroup.id}>
                        {headerGroup.headers.map(header => (
                          <Table.ColumnHeaderCell key={header.id}>
                            {header.isPlaceholder
                              ? null
                              : flexRender(header.column.columnDef.header, header.getContext())}
                          </Table.ColumnHeaderCell>
                        ))}
                      </Table.Row>
                    ))}
                  </Table.Header>
                  <Table.Body>
                    {table.getRowModel().rows.map(row => (
                      <Table.Row key={row.id}>
                        {row.getVisibleCells().map(cell => (
                          <Table.Cell key={cell.id}>
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </Table.Cell>
                        ))}
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              )}

              {(searchQuery.length >= 3 || hasActiveFilters) &&
                results.length === 0 &&
                !isSearching && (
                  <Text as="div" className="mt-3 border border-rule bg-white p-4 text-muted">
                    No schools found
                    {searchQuery.length >= 3 && ` matching "${searchQuery}"`}
                    {hasActiveFilters && ' with the selected filters'}
                  </Text>
                )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
