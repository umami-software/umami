'use client';
import {
  Button,
  Column,
  Heading,
  Loading,
  Row,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@umami/react-zen';
import { addDays, differenceInCalendarDays, format, subDays } from 'date-fns';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { GridRow } from '@/components/common/GridRow';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { BlockSkeleton, MetricsBarSkeleton } from '@/components/common/LoadingSkeletons';
import { Panel } from '@/components/common/Panel';
import {
  type SearchConsoleError,
  type SearchConsoleRow,
  useDateRange,
  useMessages,
  useSearchConsoleQuery,
  useSubscription,
  useTimezone,
  useWebsite,
} from '@/components/hooks';
import { Search } from '@/components/icons';
import { ChartTypeToggle } from '@/components/input/ChartTypeToggle';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import type { ChartType } from '@/components/metrics/PageviewsChart';
import { CHART_TYPE_CONFIG } from '@/lib/constants';
import { formatLongNumber } from '@/lib/format';
import { getItem, setItem } from '@/lib/storage';
import { SearchConsoleChart } from './SearchConsoleChart';
import { SearchConsoleTable } from './SearchConsoleTable';

const INTEGRATIONS_URL = `${process.env.cloudUrl || ''}/settings/integrations`;

export function SearchConsolePage({ websiteId }: { websiteId: string }) {
  const website = useWebsite();
  const { hasFeature, cloudMode, isLoading } = useSubscription(website?.teamId);
  const isAllowed = !cloudMode || hasFeature('searchConsole');

  if (isLoading) {
    return <Loading placement="absolute" />;
  }

  if (!isAllowed) {
    return <UpgradePlaceholder />;
  }

  return <SearchConsoleReport websiteId={websiteId} />;
}

function UpgradePlaceholder() {
  const t = useTranslations('searchConsole');
  const { t: tm, labels, messages } = useMessages();

  return (
    <Panel>
      <EmptyPlaceholder
        icon={<Search />}
        title={tm(messages.upgradeRequired, { plan: 'Pro' })}
        description={t('description')}
      >
        <Button onClick={() => window.open(`${process.env.cloudUrl}/settings/billing`, '_blank')}>
          {tm(labels.upgrade)}
        </Button>
      </EmptyPlaceholder>
    </Panel>
  );
}

function SearchConsoleReport({ websiteId }: { websiteId: string }) {
  const t = useTranslations('searchConsole');
  const { t: tm, labels } = useMessages();
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate: rangeStart, endDate: rangeEnd, unit },
  } = useDateRange({ timezone });

  // Google reports whole days, so the page works in calendar days. useDateRange returns new
  // Date objects on every render (and relative ranges move with the clock), so keying the
  // dates on the day keeps the chart from redrawing on unrelated re-renders, such as the
  // subscription refetch that runs when the window regains focus.
  const startDay = format(rangeStart, 'yyyy-MM-dd');
  const endDay = format(rangeEnd, 'yyyy-MM-dd');
  const startDate = useMemo(() => new Date(`${startDay}T00:00:00`), [startDay]);
  const endDate = useMemo(() => new Date(`${endDay}T23:59:59.999`), [endDay]);

  // Shares the overview chart's saved preference.
  const [chartType, setChartType] = useState<ChartType>(() =>
    getItem(CHART_TYPE_CONFIG) === 'line' ? 'line' : 'bar',
  );

  const handleChartTypeChange = (value: ChartType) => {
    setChartType(value);
    setItem(CHART_TYPE_CONFIG, value);
  };

  // One row per day drives both the totals and the chart.
  const daily = useSearchConsoleQuery({
    websiteId,
    startDate,
    endDate,
    dimension: 'date',
    limit: 1000,
  });

  // The same number of days immediately before, for the change on each card.
  const periodDays = differenceInCalendarDays(endDate, startDate) + 1;
  const previousStartDate = useMemo(() => subDays(startDate, periodDays), [startDate, periodDays]);
  const previousEndDate = useMemo(() => subDays(endDate, periodDays), [endDate, periodDays]);
  const previous = useSearchConsoleQuery(
    {
      websiteId,
      startDate: previousStartDate,
      endDate: previousEndDate,
      dimension: 'date',
      limit: 1000,
    },
    { enabled: !!daily.data },
  );

  const setupProblem = getSetupProblem(daily.error);
  // Cloud enforces the plan too; it wins if the dashboard's view of the plan is stale.
  const placeholder =
    daily.error?.code === 'subscription_required' ? (
      <UpgradePlaceholder />
    ) : (
      setupProblem && <SearchConsolePlaceholder problem={setupProblem} />
    );

  return (
    <Column gap>
      <WebsiteControls websiteId={websiteId} allowFilter={false} />
      {placeholder || (
        <>
          <LoadingPanel
            data={daily.data}
            isLoading={daily.isLoading || previous.isLoading}
            error={daily.error}
            minHeight="120px"
            renderLoading={() => <MetricsBarSkeleton count={4} />}
          >
            {daily.data && (
              <SearchConsoleMetrics
                rows={daily.data.rows}
                previousRows={previous.data?.rows}
                startDate={startDate}
                previousStartDate={previousStartDate}
              />
            )}
          </LoadingPanel>
          <Panel>
            <Row justifyContent="end" alignItems="center">
              <ChartTypeToggle value={chartType} onChange={handleChartTypeChange} />
            </Row>
            <LoadingPanel
              data={daily.data}
              isLoading={daily.isLoading}
              error={daily.error}
              minHeight="400px"
              renderLoading={() => <BlockSkeleton height={400} />}
            >
              {daily.data && (
                <SearchConsoleChart
                  rows={daily.data.rows}
                  minDate={startDate}
                  maxDate={endDate}
                  unit={unit}
                  chartType={chartType}
                />
              )}
            </LoadingPanel>
          </Panel>
          <GridRow layout="two">
            <Tabs>
              <Row alignItems="center" justifyContent="space-between" gap="3" wrap="wrap">
                <Heading size="base">{t('searches')}</Heading>
                <TabsList>
                  <TabsTrigger className="text-xs" value="query">
                    {t('queries')}
                  </TabsTrigger>
                  <TabsTrigger className="text-xs" value="page">
                    {t('pages')}
                  </TabsTrigger>
                </TabsList>
              </Row>
              <TabsContent value="query">
                <SearchConsoleTable
                  websiteId={websiteId}
                  startDate={startDate}
                  endDate={endDate}
                  dimension="query"
                />
              </TabsContent>
              <TabsContent value="page">
                <SearchConsoleTable
                  websiteId={websiteId}
                  startDate={startDate}
                  endDate={endDate}
                  dimension="page"
                />
              </TabsContent>
            </Tabs>
            <Tabs>
              <Row alignItems="center" justifyContent="space-between" gap="3" wrap="wrap">
                <Heading size="base">{tm(labels.audience)}</Heading>
                <TabsList>
                  <TabsTrigger className="text-xs" value="country">
                    {t('countries')}
                  </TabsTrigger>
                  <TabsTrigger className="text-xs" value="device">
                    {t('devices')}
                  </TabsTrigger>
                </TabsList>
              </Row>
              <TabsContent value="country">
                <SearchConsoleTable
                  websiteId={websiteId}
                  startDate={startDate}
                  endDate={endDate}
                  dimension="country"
                />
              </TabsContent>
              <TabsContent value="device">
                <SearchConsoleTable
                  websiteId={websiteId}
                  startDate={startDate}
                  endDate={endDate}
                  dimension="device"
                />
              </TabsContent>
            </Tabs>
          </GridRow>
        </>
      )}
    </Column>
  );
}

type DailyRow = Pick<SearchConsoleRow, 'key' | 'clicks' | 'impressions' | 'position'>;

function getTotals(rows: DailyRow[]) {
  const clicks = rows.reduce((sum, row) => sum + row.clicks, 0);
  const impressions = rows.reduce((sum, row) => sum + row.impressions, 0);
  // Google's average position is weighted by impressions.
  const position = impressions
    ? rows.reduce((sum, row) => sum + row.position * row.impressions, 0) / impressions
    : 0;
  const ctr = impressions ? clicks / impressions : 0;

  return { clicks, impressions, ctr, position };
}

function SearchConsoleMetrics({
  rows,
  previousRows,
  startDate,
  previousStartDate,
}: {
  rows: DailyRow[];
  previousRows?: DailyRow[];
  startDate: Date;
  previousStartDate: Date;
}) {
  const t = useTranslations('searchConsole');
  const current = getTotals(rows);

  // Google publishes data a few days late, so the current period is usually missing its last
  // days. Compare against the same number of days from the start of the previous period, or a
  // recent range would always look like a drop.
  const lastDay = rows
    .map(row => row.key)
    .sort()
    .at(-1);
  const previousCutoff = lastDay
    ? format(
        addDays(
          previousStartDate,
          differenceInCalendarDays(new Date(`${lastDay}T00:00:00`), startDate),
        ),
        'yyyy-MM-dd',
      )
    : null;
  const previous = getTotals(
    previousCutoff ? (previousRows ?? []).filter(row => row.key <= previousCutoff) : [],
  );

  // Without data on both sides there is nothing to compare.
  const showChange = current.impressions > 0 && previous.impressions > 0;

  return (
    <MetricsBar>
      <MetricCard
        value={current.clicks}
        change={current.clicks - previous.clicks}
        showChange={showChange}
        label={t('clicks')}
        formatValue={formatLongNumber}
      />
      <MetricCard
        value={current.impressions}
        change={current.impressions - previous.impressions}
        showChange={showChange}
        label={t('impressions')}
        formatValue={formatLongNumber}
      />
      <MetricCard
        value={current.ctr}
        change={current.ctr - previous.ctr}
        showChange={showChange}
        label={t('ctr')}
        formatValue={(n: number) => `${(n * 100).toFixed(1)}%`}
      />
      <MetricCard
        value={current.position}
        change={current.position - previous.position}
        showChange={showChange}
        // A lower position is better.
        reverseColors
        label={t('averagePosition')}
        formatValue={(n: number) => (n ? n.toFixed(1) : '-')}
      />
    </MetricsBar>
  );
}

type SetupProblem = 'notConnected' | 'propertyNotSet' | 'reconnect';

/**
 * Setup problems the customer fixes in Cloud settings, not by retrying. Anything else falls
 * through to the regular error display.
 */
function getSetupProblem(error?: SearchConsoleError | null): SetupProblem | null {
  switch (error?.code) {
    case 'not_connected':
      return 'notConnected';
    case 'property_not_set':
      return 'propertyNotSet';
    case 'authentication':
      return 'reconnect';
    default:
      return null;
  }
}

function SearchConsolePlaceholder({ problem }: { problem: SetupProblem }) {
  const t = useTranslations('searchConsole');

  return (
    <Panel>
      <EmptyPlaceholder
        icon={<Search />}
        title={t(problem)}
        description={t(`${problem}Description`)}
      >
        <Button onClick={() => window.open(INTEGRATIONS_URL, '_blank')}>
          {t('manageIntegrations')}
        </Button>
      </EmptyPlaceholder>
    </Panel>
  );
}
