'use client';

import {
  Button,
  Column,
  Heading,
  ListItem,
  Loading,
  Row,
  Select,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
} from '@umami/react-zen';
import { format, subDays, subMonths } from 'date-fns';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { GridRow } from '@/components/common/GridRow';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Panel } from '@/components/common/Panel';
import {
  type SearchConsoleError,
  type SearchConsoleType,
  useMessages,
  useSearchConsoleQuery,
  useSubscription,
  useWebsite,
} from '@/components/hooks';
import { Search } from '@/components/icons';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { formatLongNumber } from '@/lib/format';
import { SearchConsoleChart } from './SearchConsoleChart';
import { SearchConsoleTable } from './SearchConsoleTable';

const INTEGRATIONS_URL = `${process.env.cloudUrl || ''}/settings/integrations`;

type SearchConsoleMetric = 'clicks' | 'impressions' | 'ctr' | 'position';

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

  return <SearchConsoleReport websiteId={websiteId} cloudMode={cloudMode} />;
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
        <Button
          variant="primary"
          onPress={() => window.open(`${process.env.cloudUrl}/settings/billing`, '_blank')}
        >
          {tm(labels.upgrade)}
        </Button>
      </EmptyPlaceholder>
    </Panel>
  );
}

function SearchTypeFilter({
  value,
  onChange,
}: {
  value: SearchConsoleType;
  onChange: (value: SearchConsoleType) => void;
}) {
  const t = useTranslations('searchConsole');

  return (
    <Row gap="2" alignItems="center">
      <Text>{t('searchType')}</Text>

      <Select value={value} onChange={value => onChange(value as SearchConsoleType)}>
        <ListItem id="web">{t('webTextBased')}</ListItem>
        <ListItem id="webMultimodal">{t('webMultimodal')}</ListItem>
        <ListItem id="image">{t('image')}</ListItem>
        <ListItem id="video">{t('video')}</ListItem>
        <ListItem id="news">{t('news')}</ListItem>
      </Select>
    </Row>
  );
}

function SearchConsoleReport({ websiteId, cloudMode }: { websiteId: string; cloudMode: boolean }) {
  const t = useTranslations('searchConsole');
  const { t: tm, labels } = useMessages();

  const [datePreset, setDatePreset] = useState('all');
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('day');
  const [searchType, setSearchType] = useState<SearchConsoleType>('web');

  const [metrics, setMetrics] = useState<SearchConsoleMetric[]>(['clicks', 'impressions']);

  const today = format(new Date(), 'yyyy-MM-dd');

  const startDay = useMemo(() => {
    const end = new Date(`${today}T00:00:00`);

    const start =
      datePreset === '7d'
        ? subDays(end, 6)
        : datePreset === '28d'
          ? subDays(end, 27)
          : datePreset === '3m'
            ? subMonths(end, 3)
            : datePreset === '6m'
              ? subMonths(end, 6)
              : datePreset === '12m'
                ? subMonths(end, 12)
                : subMonths(end, 16);

    return format(start, 'yyyy-MM-dd');
  }, [datePreset, today]);

  const startDate = useMemo(() => new Date(`${startDay}T00:00:00`), [startDay]);

  const endDate = useMemo(() => new Date(`${today}T23:59:59.999`), [today]);

  // Google does not provide average position for Discover or Google News.
  const supportsPosition = searchType !== 'discover' && searchType !== 'googleNews';

  // Discover does not support the query dimension.
  const supportsQueryDimension = searchType !== 'discover';

  // Never send an unsupported metric to the chart.
  const visibleMetrics = useMemo(
    () => (supportsPosition ? metrics : metrics.filter(metric => metric !== 'position')),
    [metrics, supportsPosition],
  );

  // One row per day drives both the totals and the chart.
  const daily = useSearchConsoleQuery({
    websiteId,
    startDate,
    endDate,
    dimension: 'date',
    type: searchType,
    limit: 1000,
    cloudMode,
  });

  const rowDateBounds = useMemo(() => {
    const dates = daily.data?.rows.map(row => row.key).sort();

    return {
      minDate: dates?.[0],
      maxDate: dates?.[dates.length - 1],
    };
  }, [daily.data?.rows]);

  const setupProblem = getSetupProblem(daily.error);

  const isUnconfigured =
    !cloudMode && (setupProblem === 'notConnected' || setupProblem === 'propertyNotSet');

  if (isUnconfigured) {
    return (
      <Panel>
        <EmptyPlaceholder
          icon={<Search />}
          title={t('noData')}
          description={t('noDataDescription')}
        />
      </Panel>
    );
  }

  const placeholder =
    daily.error?.code === 'subscription_required' ? (
      <UpgradePlaceholder />
    ) : (
      setupProblem && (cloudMode ? <SearchConsolePlaceholder problem={setupProblem} /> : null)
    );

  return (
    <Column gap>
      <WebsiteControls websiteId={websiteId} allowFilter={false} allowDateFilter={false} />

      <Panel>
        <Row gap="3" wrap="wrap" alignItems="center" justifyContent="space-between">
          <SearchTypeFilter value={searchType} onChange={setSearchType} />

          <Row gap="2" alignItems="center">
            <Text>{t('dateRange')}</Text>

            <Select value={datePreset} onChange={value => setDatePreset(value as string)}>
              <ListItem id="7d">{t('last7Days')}</ListItem>
              <ListItem id="28d">{t('last28Days')}</ListItem>
              <ListItem id="3m">{t('last3Months')}</ListItem>
              <ListItem id="6m">{t('last6Months')}</ListItem>
              <ListItem id="12m">{t('last12Months')}</ListItem>
              <ListItem id="all">{t('allAvailable')}</ListItem>
            </Select>
          </Row>

          <Row gap="2" alignItems="center">
            <Text>{t('groupBy')}</Text>

            <Select
              value={granularity}
              onChange={value => setGranularity(value as 'day' | 'week' | 'month')}
            >
              <ListItem id="day">{t('daily')}</ListItem>
              <ListItem id="week">{t('weekly')}</ListItem>
              <ListItem id="month">{t('monthly')}</ListItem>
            </Select>
          </Row>
        </Row>
      </Panel>

      {placeholder || (
        <>
          <LoadingPanel
            data={daily.data}
            isLoading={daily.isLoading}
            error={daily.error}
            minHeight="120px"
          >
            {daily.data && (
              <SearchConsoleMetrics
                rows={daily.data.rows}
                metrics={metrics}
                onMetricsChange={setMetrics}
                supportsPosition={supportsPosition}
              />
            )}
          </LoadingPanel>

          <Panel>
            <LoadingPanel
              data={daily.data}
              isLoading={daily.isLoading}
              error={daily.error}
              minHeight="400px"
            >
              {daily.data && (
                <SearchConsoleChart
                  rows={daily.data.rows}
                  minDate={
                    rowDateBounds.minDate
                      ? new Date(`${rowDateBounds.minDate}T00:00:00`)
                      : startDate
                  }
                  maxDate={
                    rowDateBounds.maxDate ? new Date(`${rowDateBounds.maxDate}T00:00:00`) : endDate
                  }
                  unit={granularity}
                  metrics={visibleMetrics}
                />
              )}
            </LoadingPanel>
          </Panel>

          <GridRow layout="two">
            <Panel>
              <Tabs>
                <Heading size="2xl">{t('searches')}</Heading>

                <TabList>
                  {supportsQueryDimension && <Tab id="query">{t('queries')}</Tab>}

                  <Tab id="page">{t('pages')}</Tab>
                </TabList>

                {supportsQueryDimension && (
                  <TabPanel id="query">
                    <SearchConsoleTable
                      websiteId={websiteId}
                      startDate={startDate}
                      endDate={endDate}
                      dimension="query"
                      type={searchType}
                      cloudMode={cloudMode}
                    />
                  </TabPanel>
                )}

                <TabPanel id="page">
                  <SearchConsoleTable
                    websiteId={websiteId}
                    startDate={startDate}
                    endDate={endDate}
                    dimension="page"
                    type={searchType}
                    cloudMode={cloudMode}
                  />
                </TabPanel>
              </Tabs>
            </Panel>

            <Panel>
              <Tabs>
                <Heading size="2xl">{tm(labels.audience)}</Heading>

                <TabList>
                  <Tab id="country">{t('countries')}</Tab>
                  <Tab id="device">{t('devices')}</Tab>
                </TabList>

                <TabPanel id="country">
                  <SearchConsoleTable
                    websiteId={websiteId}
                    startDate={startDate}
                    endDate={endDate}
                    dimension="country"
                    type={searchType}
                    cloudMode={cloudMode}
                  />
                </TabPanel>

                <TabPanel id="device">
                  <SearchConsoleTable
                    websiteId={websiteId}
                    startDate={startDate}
                    endDate={endDate}
                    dimension="device"
                    type={searchType}
                    cloudMode={cloudMode}
                  />
                </TabPanel>
              </Tabs>
            </Panel>
          </GridRow>
        </>
      )}
    </Column>
  );
}

function SearchConsoleMetrics({
  rows,
  metrics,
  onMetricsChange,
  supportsPosition,
}: {
  rows: {
    clicks: number;
    impressions: number;
    position: number | null;
  }[];
  metrics: SearchConsoleMetric[];
  onMetricsChange: (metrics: SearchConsoleMetric[]) => void;
  supportsPosition: boolean;
}) {
  const t = useTranslations('searchConsole');

  const clicks = rows.reduce((sum, row) => sum + row.clicks, 0);
  const impressions = rows.reduce((sum, row) => sum + row.impressions, 0);

  // Only include rows for which Google actually returned a position.
  const positionRows = rows.filter(
    (row): row is typeof row & { position: number } => row.position !== null,
  );

  const positionImpressions = positionRows.reduce((sum, row) => sum + row.impressions, 0);

  const position = positionImpressions
    ? positionRows.reduce((sum, row) => sum + row.position * row.impressions, 0) /
      positionImpressions
    : 0;

  const ctr = impressions ? clicks / impressions : 0;

  const toggleMetric = (metric: SearchConsoleMetric) => {
    const next = metrics.includes(metric)
      ? metrics.filter(item => item !== metric)
      : [...metrics, metric];

    // Keep at least one supported metric selected.
    if (next.length > 0) {
      onMetricsChange(next);
    }
  };

  const renderMetric = (
    metric: SearchConsoleMetric,
    value: number,
    label: string,
    formatValue: (value: number) => string,
  ) => {
    const selected = metrics.includes(metric);
    const metricColors = {
      clicks: '#4285F4',
      impressions: '#673AB7',
      ctr: '#00897B',
      position: '#E37400',
    } as const;

    return (
      <button
        key={metric}
        type="button"
        aria-pressed={selected}
        aria-label={t('metricVisibility', { label, state: selected ? t('visible') : t('hidden') })}
        onClick={() => toggleMetric(metric)}
        style={{
          display: 'block',
          flex: 1,
          minWidth: 0,
          width: '100%',
          padding: 0,
          backgroundColor: 'transparent',
          color: 'inherit',
          textAlign: 'left',
          cursor: 'pointer',
          borderBottom: selected ? `3px solid ${metricColors[metric]}` : '3px solid transparent',
          transition: 'border-color 150ms ease',
        }}
      >
        <MetricCard value={value} label={label} formatValue={formatValue} />
      </button>
    );
  };

  return (
    <MetricsBar>
      {renderMetric('clicks', clicks, t('clicks'), formatLongNumber)}

      {renderMetric('impressions', impressions, t('impressions'), formatLongNumber)}

      {renderMetric('ctr', ctr, t('ctr'), n => `${(n * 100).toFixed(1)}%`)}

      {supportsPosition &&
        renderMetric('position', position, t('averagePosition'), n => n.toFixed(1))}
    </MetricsBar>
  );
}

type SetupProblem = 'notConnected' | 'propertyNotSet' | 'reconnect';

/**
 * Setup problems the customer fixes in Cloud settings, not by retrying.
 * Anything else falls through to the regular error display.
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
        <Button variant="primary" onPress={() => window.open(INTEGRATIONS_URL, '_blank')}>
          {t('manageIntegrations')}
        </Button>
      </EmptyPlaceholder>
    </Panel>
  );
}
