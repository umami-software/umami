import {
  Column,
  Grid,
  Heading,
  Row,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@umami/react-zen';
import { useMemo, useState } from 'react';
import { GridRow } from '@/components/common/GridRow';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { BlockSkeleton, MetricsBarSkeleton } from '@/components/common/LoadingSkeletons';
import { Panel } from '@/components/common/Panel';
import { ToggleTabs } from '@/components/common/ToggleTabs';
import {
  useDateRange,
  useMessages,
  useNavigation,
  useRevenueChartQuery,
  useRevenueStatsQuery,
} from '@/components/hooks';
import { CurrencySelect } from '@/components/input/CurrencySelect';
import { CURRENCY_CONFIG, DEFAULT_CURRENCY } from '@/lib/constants';
import { getItem, setItem } from '@/lib/storage';
import { SessionModal } from '../../sessions/SessionModal';
import { RevenueChart } from './RevenueChart';
import { RevenueMetricsBar } from './RevenueMetricsBar';
import { RevenueMetricsTable } from './RevenueMetricsTable';
import { RevenueSessionsDataTable } from './RevenueSessionsDataTable';

type RevenueChartMode = 'period' | 'cumulative';
type SourceTab = 'referrer' | 'channel';
type LocationTab = 'country' | 'region';

export interface RevenueProps {
  websiteId: string;
  startDate: Date;
  endDate: Date;
  unit: string;
}

export function Revenue({ websiteId, startDate, endDate, unit }: RevenueProps) {
  const [sourceTab, setSourceTab] = useState<SourceTab>('referrer');
  const [locationTab, setLocationTab] = useState<LocationTab>('country');
  const [currency, setCurrency] = useState(
    getItem(CURRENCY_CONFIG) || process.env.defaultCurrency || DEFAULT_CURRENCY,
  );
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
  const data = useMemo(
    () =>
      chartQuery.data && statsQuery.data
        ? { chart: chartQuery.data.chart, total: statsQuery.data }
        : null,
    [chartQuery.data, statsQuery.data],
  );
  const error = chartQuery.error || statsQuery.error;
  const isFetching = chartQuery.isFetching || statsQuery.isFetching;
  const isLoading = chartQuery.isLoading || statsQuery.isLoading;
  const revenueChartModeItems = [
    { value: 'period', label: t(labels.period) },
    { value: 'cumulative', label: t(labels.cumulative) },
  ];

  return (
    <Column gap>
      <Grid columns="280px" gap>
        <CurrencySelect value={currency} onChange={handleCurrencyChange} />
      </Grid>
      <LoadingPanel
        data={data}
        isLoading={isLoading}
        isFetching={isFetching}
        error={error}
        renderLoading={() => (
          <Column gap>
            <MetricsBarSkeleton count={4} />
            <Panel>
              <BlockSkeleton height={400} />
            </Panel>
          </Column>
        )}
      >
        {data && (
          <Column gap>
            <RevenueMetricsBar data={data.total} currency={currency} />
            <Panel>
              <Row justifyContent="end">
                <Select
                  items={revenueChartModeItems}
                  value={revenueChartMode}
                  onValueChange={value => handleRevenueChartModeChange(value as RevenueChartMode)}
                >
                  <SelectTrigger style={{ width: 140 }}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent side="bottom" align="end" alignItemWithTrigger={false}>
                    <SelectGroup>
                      {revenueChartModeItems.map(item => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Row>
              <RevenueChart
                data={data.chart}
                mode={revenueChartMode}
                unit={unit}
                minDate={startDate}
                maxDate={endDate}
                currency={currency}
                allowBarDrill={true}
              />
            </Panel>
            <Grid gap="3">
              <GridRow layout="two">
                <Panel>
                  <ToggleTabs
                    title={t(labels.sources)}
                    headingSize="2xl"
                    value={sourceTab}
                    onChange={id => setSourceTab(id as SourceTab)}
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
                            totalRevenue={Number(data?.total.sum) || 0}
                            enabled={sourceTab === 'referrer'}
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
                            totalRevenue={Number(data?.total.sum) || 0}
                            enabled={sourceTab === 'channel'}
                          />
                        ),
                      },
                    ]}
                  />
                </Panel>
                <Panel>
                  <ToggleTabs
                    title={t(labels.location)}
                    headingSize="2xl"
                    value={locationTab}
                    onChange={id => setLocationTab(id as LocationTab)}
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
                            totalRevenue={Number(data?.total.sum) || 0}
                            enabled={locationTab === 'country'}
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
                            totalRevenue={Number(data?.total.sum) || 0}
                            enabled={locationTab === 'region'}
                          />
                        ),
                      },
                    ]}
                  />
                </Panel>
              </GridRow>
            </Grid>
            <Column gap>
              <Heading size="2xl">{t(labels.customers)}</Heading>
              <RevenueSessionsDataTable websiteId={websiteId} currency={currency} />
            </Column>
          </Column>
        )}
      </LoadingPanel>
      <SessionModal websiteId={websiteId} />
    </Column>
  );
}
