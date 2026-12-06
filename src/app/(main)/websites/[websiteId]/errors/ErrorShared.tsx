'use client';
import {
  Button,
  Column,
  DialogFooter,
  Grid,
  Icon,
  Row,
  Text,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  useDebounce,
  useTheme,
} from '@umami/react-zen';
import { format } from 'date-fns';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo, useState } from 'react';
import { BarChart } from '@/components/charts/BarChart';
import { ComboBox } from '@/components/common/ComboBox';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { Panel } from '@/components/common/Panel';
import {
  useChartType,
  useDateRange,
  useFilters,
  useFormat,
  useMessages,
  useMobile,
  useTimezone,
} from '@/components/hooks';
import { useApi } from '@/components/hooks/useApi';
import { useDateParameters } from '@/components/hooks/useDateParameters';
import { useLocale } from '@/components/hooks/useLocale';
import { useNavigation } from '@/components/hooks/useNavigation';
import { ListFilter, X } from '@/components/icons';
import { ChartTypeToggle } from '@/components/input/ChartTypeToggle';
import { DialogButton } from '@/components/input/DialogButton';
import { FilterItem } from '@/components/input/FilterBar';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { WebsiteDateFilter } from '@/components/input/WebsiteDateFilter';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { renderDateLabels } from '@/lib/charts';
import { getThemeColors } from '@/lib/colors';
import { DATE_FUNCTIONS, generateTimeSeries } from '@/lib/date';
import { formatLongNumber } from '@/lib/format';

export function useErrorFilters() {
  const { startAt, endAt } = useDateParameters();
  const { query } = useNavigation();
  return {
    startAt,
    endAt,
    page: Math.max(1, Math.min(10000, Number(query.page) || 1)),
    pageSize: 25,
    ...Object.fromEntries(
      ['status', 'search', 'release', 'environment', 'browser', 'urlPath']
        .filter(key => query[key])
        .map(key => [key, query[key]]),
    ),
  };
}

export function useErrorQuery(
  websiteId: string,
  path: string,
  params: object = {},
  enabled = true,
) {
  const { get, useQuery } = useApi();
  return useQuery({
    queryKey: ['errors', websiteId, path, params],
    queryFn: () => get(`/websites/${websiteId}/errors${path}`, params),
    enabled,
  });
}

const VALUE_FIELDS = ['release', 'environment', 'browser', 'urlPath'] as const;
type ValueField = (typeof VALUE_FIELDS)[number];

const STATUS_ALL = 'all';

/**
 * Top control bar for error pages: left-aligned Filter button, right-aligned date picker,
 * and active filter chips on their own row below (matching WebsiteControls + FilterBar).
 */
export function ErrorControls({ websiteId, issueId }: { websiteId: string; issueId?: string }) {
  return (
    <Column gap>
      <Grid columns={{ base: '1fr', md: 'auto 1fr' }} gap>
        <Row alignItems="center" justifyContent="flex-start" gap="4">
          <ErrorFilterButton websiteId={websiteId} issueId={issueId} />
        </Row>
        <Row alignItems="center" justifyContent={{ base: 'flex-start', md: 'flex-end' }}>
          <WebsiteDateFilter websiteId={websiteId} />
        </Row>
      </Grid>
      <ErrorFilterBar />
    </Column>
  );
}

export function ErrorStatusFilter() {
  const t = useTranslations('errorTracking');
  const { query, router, updateParams } = useNavigation();
  const value = query.status || STATUS_ALL;

  const statusItems = [
    { value: STATUS_ALL, label: t('all') },
    { value: 'unresolved', label: t('unresolved') },
    { value: 'resolved', label: t('resolved') },
    { value: 'ignored', label: t('ignored') },
  ];

  const handleChange = (next: string) => {
    router.replace(
      updateParams({
        status: next === STATUS_ALL ? undefined : next,
        page: 1,
        occurrence: undefined,
      }),
      { scroll: false },
    );
  };

  return (
    <SegmentedControl
      items={statusItems}
      value={value}
      onChange={handleChange}
      aria-label={t('status')}
    />
  );
}

export function ErrorFilterButton({ websiteId, issueId }: { websiteId: string; issueId?: string }) {
  const { t: tm, labels } = useMessages();
  const label = tm(labels.filter);

  return (
    <DialogButton icon={<ListFilter />} label={label} title={label} variant="outline">
      {({ close }) => <ErrorFilterForm websiteId={websiteId} issueId={issueId} onClose={close} />}
    </DialogButton>
  );
}

export function ErrorFilterBar() {
  const t = useTranslations('errorTracking');
  const { t: tm, labels } = useMessages();
  const { formatValue } = useFormat();
  const { operatorLabels } = useFilters();
  const { query, router, updateParams } = useNavigation();

  const activeFilters = VALUE_FIELDS.filter(key => Boolean(query[key]));

  if (!activeFilters.length) {
    return null;
  }

  const clearField = (key: ValueField) => {
    router.replace(updateParams({ [key]: undefined, page: 1, occurrence: undefined }), {
      scroll: false,
    });
  };

  const clearAll = () => {
    const cleared = Object.fromEntries(VALUE_FIELDS.map(key => [key, undefined]));
    router.replace(updateParams({ ...cleared, page: 1, occurrence: undefined }), {
      scroll: false,
    });
  };

  return (
    <Row gap alignItems="center" justifyContent="space-between" wrap="wrap">
      <Row
        alignItems="center"
        gap="2"
        wrap="wrap"
        minWidth="0"
        width={{ base: '100%', md: 'auto' }}
      >
        {activeFilters.map(key => {
          const raw = String(query[key]);
          const displayValue = key === 'browser' ? formatValue(raw, 'browser') : raw;

          return (
            <FilterItem
              key={key}
              name={key}
              label={t(key)}
              operator={operatorLabels.eq}
              value={[displayValue]}
              removeLabel={tm(labels.remove)}
              onRemove={() => clearField(key)}
            />
          );
        })}
      </Row>
      <Row alignItems="center">
        <Tooltip>
          <TooltipTrigger
            delay={0}
            render={
              <Button
                variant="ghost"
                className="hover:bg-transparent"
                aria-label={tm(labels.clearAll)}
                onClick={clearAll}
              />
            }
          >
            <Icon>
              <X />
            </Icon>
          </TooltipTrigger>
          <TooltipContent>
            <Text>{tm(labels.clearAll)}</Text>
          </TooltipContent>
        </Tooltip>
      </Row>
    </Row>
  );
}

function ErrorFilterForm({
  websiteId,
  issueId,
  onClose,
}: {
  websiteId: string;
  issueId?: string;
  onClose?: () => void;
}) {
  const { t: tm, labels } = useMessages();
  const { isMobile } = useMobile();
  const { query, router, updateParams } = useNavigation();
  const [draft, setDraft] = useState<Record<ValueField, string | null>>(() => ({
    release: (query.release as string) || null,
    environment: (query.environment as string) || null,
    browser: (query.browser as string) || null,
    urlPath: (query.urlPath as string) || null,
  }));

  const handleReset = () => {
    setDraft({ release: null, environment: null, browser: null, urlPath: null });
  };

  const handleApply = () => {
    router.replace(
      updateParams({
        release: draft.release || undefined,
        environment: draft.environment || undefined,
        browser: draft.browser || undefined,
        urlPath: draft.urlPath || undefined,
        page: 1,
        occurrence: undefined,
      }),
      { scroll: false },
    );
    onClose?.();
  };

  return (
    <Column width={isMobile ? '100%' : '360px'} gap="4">
      <Column gap="3">
        {VALUE_FIELDS.map(key => (
          <ErrorValueFilter
            key={key}
            websiteId={websiteId}
            issueId={issueId}
            type={key}
            value={draft[key]}
            onChange={value => setDraft(prev => ({ ...prev, [key]: value }))}
          />
        ))}
      </Column>
      <DialogFooter>
        <Button
          variant="outline"
          onClick={handleReset}
          style={isMobile ? undefined : { marginRight: 'auto' }}
        >
          {tm(labels.reset)}
        </Button>
        <Button variant="outline" onClick={onClose}>
          {tm(labels.cancel)}
        </Button>
        <Button onClick={handleApply}>{tm(labels.apply)}</Button>
      </DialogFooter>
    </Column>
  );
}

function ErrorValueFilter({
  websiteId,
  issueId,
  type,
  value,
  onChange,
}: {
  websiteId: string;
  issueId?: string;
  type: ValueField;
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const t = useTranslations('errorTracking');
  const { t: tm, labels } = useMessages();
  const { page: _page, pageSize: _pageSize, ...filters } = useErrorFilters();
  const [search, setSearch] = useState('');
  const searchValue = useDebounce(search, 300);
  const { data, isLoading } = useErrorQuery(websiteId, `${issueId ? `/${issueId}` : ''}/values`, {
    ...filters,
    type,
    value: searchValue || undefined,
  });
  const items = useMemo(
    () => [...new Set([value, ...(data || []).map((row: any) => row.value)].filter(Boolean))],
    [value, data],
  ) as string[];

  return (
    <ComboBox
      label={t(type)}
      placeholder={tm(labels.select)}
      value={value}
      onValueChange={onChange}
      onInputValueChange={(input, details) => {
        if (details.reason === 'input-change') setSearch(input);
      }}
      filter={null}
      showClear={!!value}
      isLoading={isLoading}
      items={items}
    />
  );
}

/** Sums UTC daily series rows into the chart's unit so long date ranges stay readable. */
function bucketSeries(series: Array<{ date: string; occurrences: number }>, unit: string) {
  const start = DATE_FUNCTIONS[unit].start;
  const totals = new Map<string, number>();

  for (const row of series) {
    // The API groups by UTC calendar day; parse as local midnight to keep the day aligned.
    const x = format(start(new Date(`${row.date}T00:00:00`)), "yyyy-MM-dd'T'HH:mm:ss");
    totals.set(x, (totals.get(x) || 0) + row.occurrences);
  }

  return [...totals].map(([x, y]) => ({ x, y }));
}

export function ErrorStats({
  data,
  startAt,
  endAt,
  isLoading = false,
  error,
  showIssues = true,
}: {
  data?: {
    occurrences: number;
    visits: number;
    issues: number;
    series?: Array<{ date: string; occurrences: number }>;
  };
  startAt: number;
  endAt: number;
  isLoading?: boolean;
  error?: unknown;
  showIssues?: boolean;
}) {
  const t = useTranslations('errorTracking');
  const { theme } = useTheme();
  const { locale, dateLocale } = useLocale();
  const { timezone } = useTimezone();
  const {
    dateRange: { unit },
  } = useDateRange({ timezone });
  const [chartType, handleChartTypeChange] = useChartType();
  const { colors } = useMemo(() => getThemeColors(theme), [theme]);

  const chartUnit = unit === 'minute' || unit === 'hour' ? 'day' : unit;
  const minDate = useMemo(
    () => new Date(`${new Date(startAt).toISOString().slice(0, 10)}T00:00:00`),
    [startAt],
  );
  const maxDate = useMemo(
    () => new Date(`${new Date(endAt).toISOString().slice(0, 10)}T23:59:59.999`),
    [endAt],
  );

  const chartData: any = useMemo(() => {
    const points = generateTimeSeries(
      bucketSeries(data?.series || [], chartUnit),
      minDate,
      maxDate,
      chartUnit,
      dateLocale,
    );

    return {
      __id: Date.now(),
      datasets: [
        {
          label: t('occurrences'),
          data:
            chartType === 'line' ? points.map(point => ({ ...point, y: point.y ?? 0 })) : points,
          ...colors.chart.visitors,
        },
      ],
    };
  }, [data?.series, chartUnit, minDate, maxDate, dateLocale, chartType, colors, t]);

  const renderXLabel = useCallback(renderDateLabels(chartUnit, locale), [chartUnit, locale]);

  if (error && !isLoading) {
    return <ErrorMessage />;
  }

  const metricKeys = showIssues
    ? (['occurrences', 'visits', 'issues'] as const)
    : (['occurrences', 'visits'] as const);

  return (
    <Column gap>
      <MetricsBar aria-busy={isLoading}>
        {metricKeys.map(key => (
          <MetricCard
            key={key}
            label={t(key)}
            value={data?.[key] ?? 0}
            formatValue={formatLongNumber}
            loading={isLoading}
          />
        ))}
      </MetricsBar>
      <Panel>
        <Row justifyContent="end" alignItems="center">
          <ChartTypeToggle value={chartType} onChange={handleChartTypeChange} />
        </Row>
        <BarChart
          chartData={chartData}
          chartType={chartType}
          loading={isLoading}
          minDate={minDate}
          maxDate={maxDate}
          unit={chartUnit}
          renderXLabel={renderXLabel}
          height="400px"
        />
      </Panel>
    </Column>
  );
}
