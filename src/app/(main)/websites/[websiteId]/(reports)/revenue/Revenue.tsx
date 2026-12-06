import { Column, Grid, Heading } from '@umami/react-zen';
import { type ReactNode, useState } from 'react';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { GridRow, SECTION_GAP } from '@/components/common/GridRow';
import { ToggleTabs } from '@/components/common/ToggleTabs';
import {
  useChartType,
  useDateRange,
  useMessages,
  useNavigation,
  useRevenueChartQuery,
  useRevenueStatsQuery,
} from '@/components/hooks';
import { ChartTypeToggle } from '@/components/input/ChartTypeToggle';
import { CurrencySelect } from '@/components/input/CurrencySelect';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { MetricsChartPanel } from '@/components/metrics/MetricsChartPanel';
import { CURRENCY_CONFIG, DEFAULT_CURRENCY } from '@/lib/constants';
import { getItem, setItem } from '@/lib/storage';
import { SessionModal } from '../../sessions/SessionModal';
import { RevenueChart } from './RevenueChart';
import { RevenueMetricsBar } from './RevenueMetricsBar';
import { RevenueMetricsTable } from './RevenueMetricsTable';
import { RevenueSessionsDataTable } from './RevenueSessionsDataTable';

type RevenueChartMode = 'period' | 'cumulative';

export interface RevenueProps {
  websiteId: string;
  startDate: Date;
  endDate: Date;
  unit: string;
  controls?: ReactNode;
}

export function Revenue({ websiteId, startDate, endDate, unit, controls }: RevenueProps) {
  const [currency, setCurrency] = useState(
    getItem(CURRENCY_CONFIG) || process.env.defaultCurrency || DEFAULT_CURRENCY,
  );
  const [chartType, handleChartTypeChange] = useChartType();
  const {
    router,
    query: { revenueChart },
    updateParams,
  } = useNavigation();
  const revenueChartMode: RevenueChartMode =
    revenueChart === 'cumulative' ? 'cumulative' : 'period';

  const handleCurrencyChange = (value: string) => {
    setCurrency(value);
    setItem(CURRENCY_CONFIG, value);
  };

  const handleRevenueChartModeChange = (value: RevenueChartMode) => {
    router.push(updateParams({ revenueChart: value }));
  };

  const { t, labels } = useMessages();
  const { compare } = useDateRange();
  const chartQuery = useRevenueChartQuery(websiteId, currency);
  const statsQuery = useRevenueStatsQuery({ websiteId, currency, compare });

  const isStatsPending = statsQuery.isLoading || statsQuery.isFetching;
  const isChartPending = chartQuery.isLoading || chartQuery.isFetching;
  const totalRevenue = Number(statsQuery.data?.sum) || 0;

  const revenueChartModeItems: { value: RevenueChartMode; label: string }[] = [
    { value: 'period', label: t(labels.period) },
    { value: 'cumulative', label: t(labels.cumulative) },
  ];

  return (
    <Column gap={SECTION_GAP}>
      <Column gap>
        {controls}
        <Grid columns={{ base: '1fr', sm: '280px' }} gap>
          <CurrencySelect value={currency} onChange={handleCurrencyChange} />
        </Grid>
        <MetricsChartPanel
          metrics={
            <RevenueMetricsBar
              data={statsQuery.data}
              currency={currency}
              loading={isStatsPending}
              error={statsQuery.error}
            />
          }
          controls={
            <>
              <SegmentedControl<RevenueChartMode>
                size="sm"
                value={revenueChartMode}
                onChange={handleRevenueChartModeChange}
                items={revenueChartModeItems}
                aria-label={t(labels.revenue)}
              />
              {revenueChartMode === 'period' && (
                <ChartTypeToggle value={chartType} onChange={handleChartTypeChange} />
              )}
            </>
          }
        >
          {chartQuery.error && !isChartPending ? (
            <ErrorMessage />
          ) : (
            <RevenueChart
              data={chartQuery.data?.chart}
              mode={revenueChartMode}
              chartType={chartType}
              loading={isChartPending}
              unit={unit}
              minDate={startDate}
              maxDate={endDate}
              currency={currency}
              allowBarDrill={true}
            />
          )}
        </MetricsChartPanel>
      </Column>
      <GridRow layout="two">
        <Column>
          <ToggleTabs
            title={t(labels.sources)}
            items={[
              {
                id: 'referrer',
                label: t(labels.referrers),
                content: (
                  <RevenueMetricsTable
                    websiteId={websiteId}
                    currency={currency}
                    type="referrer"
                    title={t(labels.referrer)}
                    totalRevenue={totalRevenue}
                  />
                ),
              },
              {
                id: 'channel',
                label: t(labels.channels),
                content: (
                  <RevenueMetricsTable
                    websiteId={websiteId}
                    currency={currency}
                    type="channel"
                    title={t(labels.channel)}
                    totalRevenue={totalRevenue}
                  />
                ),
              },
            ]}
          />
        </Column>
        <Column>
          <ToggleTabs
            title={t(labels.location)}
            items={[
              {
                id: 'country',
                label: t(labels.countries),
                content: (
                  <RevenueMetricsTable
                    websiteId={websiteId}
                    currency={currency}
                    type="country"
                    title={t(labels.country)}
                    totalRevenue={totalRevenue}
                  />
                ),
              },
              {
                id: 'region',
                label: t(labels.regions),
                content: (
                  <RevenueMetricsTable
                    websiteId={websiteId}
                    currency={currency}
                    type="region"
                    title={t(labels.region)}
                    totalRevenue={totalRevenue}
                  />
                ),
              },
            ]}
          />
        </Column>
      </GridRow>
      <Column gap="2">
        <Heading size="base">{t(labels.customers)}</Heading>
        <RevenueSessionsDataTable websiteId={websiteId} currency={currency} />
      </Column>
      <SessionModal websiteId={websiteId} />
    </Column>
  );
}
