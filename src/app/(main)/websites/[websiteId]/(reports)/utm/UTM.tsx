import { Column, DataColumn, DataTable, Grid, Row, SearchInput, Text } from '@umami/react-zen';
import { useMemo, useState } from 'react';
import { PieChart } from '@/components/charts/PieChart';
import { DataToolbar } from '@/components/common/DataToolbar';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { FilterLink } from '@/components/common/FilterLink';
import { SECTION_GAP } from '@/components/common/GridRow';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { Pager } from '@/components/common/Pager';
import { Panel } from '@/components/common/Panel';
import { PercentageProgress } from '@/components/common/PercentageBar';
import { SortableLabel } from '@/components/common/SortableLabel';
import { useLocale, useMessages, useMobile, useUTMMetricsQuery } from '@/components/hooks';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import tableStyles from '@/components/metrics/MetricsTable.module.css';
import { CHART_COLORS } from '@/lib/constants';
import { formatLongNumber } from '@/lib/format';

export const UTM_DIMENSIONS = [
  { param: 'utm_source', labelKey: 'source', filterType: 'utmSource' },
  { param: 'utm_medium', labelKey: 'medium', filterType: 'utmMedium' },
  { param: 'utm_campaign', labelKey: 'campaign', filterType: 'utmCampaign' },
  { param: 'utm_content', labelKey: 'content', filterType: 'utmContent' },
  { param: 'utm_term', labelKey: 'term', filterType: 'utmTerm' },
] as const;

export type UTMDimensionParam = (typeof UTM_DIMENSIONS)[number]['param'];

const PAGE_SIZE = 20;
const DEFAULT_LOADING_ROWS = 6;
const MAX_CHART_SLICES = 10;

type SortKey = 'label' | 'views';
type SortDirection = 'asc' | 'desc';

interface UTMRow {
  id: string;
  label: string;
  views: number;
  percent: number;
}

export interface UTMProps {
  websiteId: string;
  startDate: Date;
  endDate: Date;
}

export function buildUtmChartData(items: { utm: string; views: number }[], otherLabel: string) {
  const normalized = items.map(({ utm, views }) => ({
    label: utm,
    views: Number(views) || 0,
  }));
  const top = normalized.slice(0, MAX_CHART_SLICES);
  const otherTotal = normalized.slice(MAX_CHART_SLICES).reduce((sum, item) => sum + item.views, 0);
  const slices = otherTotal > 0 ? [...top, { label: otherLabel, views: otherTotal }] : top;

  return {
    labels: slices.map(item => item.label),
    datasets: [
      {
        data: slices.map(item => item.views),
        backgroundColor: slices.map((_, index) => CHART_COLORS[index % CHART_COLORS.length]),
        borderWidth: 0,
      },
    ],
  };
}

export function getUtmDimension(param: string) {
  return UTM_DIMENSIONS.find(item => item.param === param);
}

export function UTM({ websiteId, startDate, endDate }: UTMProps) {
  const { t, labels } = useMessages();
  const { isPhone } = useMobile();
  const { locale } = useLocale();
  const [param, setParam] = useState<UTMDimensionParam>('utm_source');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({
    key: 'views',
    direction: 'desc',
  });
  const [page, setPage] = useState(1);

  const handleParamChange = (next: UTMDimensionParam) => {
    setParam(next);
    setSearch('');
    setSort({ key: 'views', direction: 'desc' });
    setPage(1);
  };

  const dimension = getUtmDimension(param) ?? UTM_DIMENSIONS[0];
  const dimensionLabel = t(labels[dimension.labelKey]);

  const { data, error, isLoading, isFetching } = useUTMMetricsQuery({
    websiteId,
    startDate,
    endDate,
    type: param,
  });

  const isPending = isLoading || isFetching;
  const items = data ?? [];

  const allRows = useMemo<UTMRow[]>(() => {
    const total = items.reduce((sum, { views }) => sum + (Number(views) || 0), 0);

    return items.map(({ utm, views }, index) => {
      const count = Number(views) || 0;

      return {
        id: `${utm}-${index}`,
        label: utm,
        views: count,
        percent: total > 0 ? (count / total) * 100 : 0,
      };
    });
  }, [items]);

  const rows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase(locale);
    const filtered = term
      ? allRows.filter(row => row.label.toLocaleLowerCase(locale).includes(term))
      : allRows;
    const sign = sort.direction === 'asc' ? 1 : -1;

    return [...filtered].sort((a, b) =>
      sort.key === 'label'
        ? sign * a.label.localeCompare(b.label, locale)
        : sign * (a.views - b.views),
    );
  }, [allRows, search, sort, locale]);

  const currentPage = Math.min(page, Math.max(1, Math.ceil(rows.length / PAGE_SIZE)));
  const pageRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const chartData = useMemo(
    () => buildUtmChartData(items, t(labels.other)),
    [items, t, labels.other],
  );

  const dimensionItems = UTM_DIMENSIONS.map(({ param: value, labelKey }) => ({
    value,
    label: t(labels[labelKey]),
  }));

  const sortable = (key: SortKey, label: string) => (
    <SortableLabel
      label={label}
      sortKey={key}
      defaultDirection={key === 'label' ? 'asc' : 'desc'}
      direction={sort.key === key ? sort.direction : null}
      onSort={direction => {
        setSort({ key, direction });
        setPage(1);
      }}
    />
  );

  const searchDisabled = !isPending && !search.trim() && allRows.length === 0;

  return (
    <Column gap="4">
      <DataToolbar
        search={
          <div style={{ width: '100%', maxWidth: 280 }}>
            <SearchInput
              value={search}
              onSearch={value => {
                setSearch(value);
                setPage(1);
              }}
              disabled={searchDisabled}
              placeholder={t(labels.search)}
              style={{ width: '100%' }}
            />
          </div>
        }
      >
        <SegmentedControl<UTMDimensionParam>
          value={param}
          onChange={handleParamChange}
          items={dimensionItems}
          aria-label={t(labels.utm)}
        />
      </DataToolbar>
      {error && !isPending ? (
        <ErrorMessage />
      ) : (
        <Grid columns={{ base: '1fr', lg: '3fr 2fr' }} gap={SECTION_GAP} alignItems="start">
          <Column gap="4" minWidth="0">
            <OverlayScrollArea orientation="horizontal">
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' }}>
                <DataTable
                  data={pageRows}
                  loading={isPending}
                  loadingRows={DEFAULT_LOADING_ROWS}
                  emptyState={<Empty />}
                  aria-busy={isPending}
                >
                  <DataColumn
                    id="label"
                    label={sortable('label', dimensionLabel)}
                    width="minmax(120px, 1fr)"
                  >
                    {(row: UTMRow) => (
                      <Row overflow="hidden" minWidth="0">
                        <FilterLink type={dimension.filterType} value={row.label} />
                      </Row>
                    )}
                  </DataColumn>
                  <DataColumn
                    id="percent"
                    align="end"
                    width={isPhone ? 'auto' : 'minmax(0, 136px)'}
                  >
                    {(row: UTMRow) => <PercentageProgress value={row.percent} showBar={!isPhone} />}
                  </DataColumn>
                  <DataColumn
                    id="views"
                    label={sortable('views', t(labels.views))}
                    align="end"
                    width="96px"
                  >
                    {(row: UTMRow) => (
                      <Row
                        alignItems="center"
                        justifyContent="flex-end"
                        border="left"
                        borderColor="input"
                        paddingLeft="3"
                        width="100%"
                      >
                        <Text
                          weight="bold"
                          className={tableStyles.number}
                          title={String(row.views)}
                        >
                          {formatLongNumber(row.views)}
                        </Text>
                      </Row>
                    )}
                  </DataColumn>
                </DataTable>
              </div>
            </OverlayScrollArea>
            {rows.length > PAGE_SIZE && (
              <Row>
                <Pager
                  page={currentPage}
                  pageSize={PAGE_SIZE}
                  count={rows.length}
                  onPageChange={setPage}
                />
              </Row>
            )}
          </Column>
          <Panel minWidth="0" overflow="hidden">
            {!isPending && items.length === 0 ? (
              <Empty height="320px" />
            ) : (
              <PieChart type="doughnut" chartData={chartData} loading={isPending} height="320px" />
            )}
          </Panel>
        </Grid>
      )}
    </Column>
  );
}
